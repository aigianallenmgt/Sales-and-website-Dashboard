// Minimal GA4 Data API (v1beta) client over REST.
// Auth: service-account JWT (RS256) exchanged at Google's token endpoint for an
// access token with the read-only Analytics scope. Docs:
//   developers.google.com/identity/protocols/oauth2/service-account (HTTP/REST)
//   developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport
import { SignJWT, importPKCS8 } from "jose";
import { COMPANIES, type CompanyKey } from "@/lib/companies";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const API = "https://analyticsdata.googleapis.com/v1beta";

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

let cachedToken: { token: string; exp: number } | null = null;

function serviceAccount(): ServiceAccount {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not set");
  let j: ServiceAccount;
  try {
    j = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON");
  }
  if (!j.client_email || !j.private_key) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON lacks client_email/private_key");
  // Keys pasted on one line often carry literal "\n".
  return { client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, "\n") };
}

async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;
  const sa = serviceAccount();
  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Google token error: ${body.error_description ?? body.error ?? res.status}`);
  cachedToken = { token: body.access_token, exp: now + Number(body.expires_in ?? 3600) };
  return cachedToken.token;
}

export function ga4Property(company: CompanyKey): string {
  const env = COMPANIES[company].ga4PropertyEnv;
  const id = process.env[env];
  if (!id) throw new Error(`${env} is not set`);
  if (!/^\d+$/.test(id)) throw new Error(`${env} must be the numeric GA4 property ID`);
  return id;
}

// ---- Request / response shapes (subset) ----
export interface FilterExpression {
  andGroup?: { expressions: FilterExpression[] };
  filter?: {
    fieldName: string;
    inListFilter?: { values: string[]; caseSensitive?: boolean };
    stringFilter?: { value: string; matchType?: string };
  };
}
export interface RunReportRequest {
  dateRanges: { startDate: string; endDate: string }[];
  dimensions?: { name: string }[];
  metrics: { name: string }[];
  dimensionFilter?: FilterExpression;
  orderBys?: ({ metric: { metricName: string }; desc?: boolean } | { dimension: { dimensionName: string }; desc?: boolean })[];
  limit?: string;
  keepEmptyRows?: boolean;
}
export interface RunReportResponse {
  dimensionHeaders?: { name: string }[];
  metricHeaders?: { name: string; type: string }[];
  rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
  rowCount?: number;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    const j = await res.json().catch(() => ({}));
    throw new Error(`GA4 ${res.status}: ${j.error?.message ?? res.statusText}`);
  }
}

/** Runs up to 5 reports per call (batchRunReports limit); larger lists are split. */
export async function runReports(property: string, requests: RunReportRequest[]): Promise<RunReportResponse[]> {
  const chunks: RunReportRequest[][] = [];
  for (let i = 0; i < requests.length; i += 5) chunks.push(requests.slice(i, i + 5));
  const results = await Promise.all(
    chunks.map((c) => post<{ reports: RunReportResponse[] }>(`properties/${property}:batchRunReports`, { requests: c })),
  );
  return results.flatMap((r) => r.reports);
}

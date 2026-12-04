// The two independent accounts. Data from the two is never mixed: every
// server function takes a CompanyKey and reads only that company's tokens.
export type CompanyKey = "gvl" | "northstar";

export interface CompanyConfig {
  key: CompanyKey;
  name: string;
  /** Base file name in /public/logos (extension auto-detected). */
  logo: string;
  hubspotTokenEnv: string;
  ga4PropertyEnv: string;
}

export const COMPANIES: Record<CompanyKey, CompanyConfig> = {
  gvl: {
    key: "gvl",
    name: "GVL Poly",
    logo: "gvl-poly",
    hubspotTokenEnv: "HUBSPOT_TOKEN_GVL",
    ga4PropertyEnv: "GA4_PROPERTY_GVL",
  },
  northstar: {
    key: "northstar",
    name: "NorthStar MedTech",
    logo: "northstar",
    hubspotTokenEnv: "HUBSPOT_TOKEN_NORTHSTAR",
    ga4PropertyEnv: "GA4_PROPERTY_NORTHSTAR",
  },
};

export const DEFAULT_COMPANY: CompanyKey = "gvl";
export const COMPANY_KEYS = Object.keys(COMPANIES) as CompanyKey[];

export function isCompanyKey(v: unknown): v is CompanyKey {
  return typeof v === "string" && v in COMPANIES;
}

export function hubspotToken(company: CompanyKey): string {
  const env = COMPANIES[company].hubspotTokenEnv;
  const token = process.env[env];
  if (!token) throw new Error(`${env} is not set`);
  return token;
}

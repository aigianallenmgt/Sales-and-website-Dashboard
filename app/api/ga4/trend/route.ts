import { NextResponse } from "next/server";
import { isCompanyKey } from "@/lib/companies";
import { filtersFromParams, isWebsiteField, type FilterField } from "@/lib/filters";
import { isWebsiteMetric, trendReport, type WebsiteMetric } from "@/lib/ga4/website";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/ga4/trend?company=&metrics=sessions,bounceRate&breakdown=country&f=... (last 12 months, weekly). */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const company = p.get("company");
  if (!isCompanyKey(company)) return NextResponse.json({ error: "Unknown company" }, { status: 400 });
  const metrics = (p.get("metrics") ?? "sessions").split(",").filter(isWebsiteMetric) as WebsiteMetric[];
  const b = p.get("breakdown");
  const breakdown = b && isWebsiteField(b as FilterField) ? (b as Parameters<typeof trendReport>[2]) : null;
  try {
    return NextResponse.json(await trendReport(company, metrics.length ? metrics : ["sessions"], breakdown, filtersFromParams(p)));
  } catch (e) {
    console.error("[ga4 trend]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

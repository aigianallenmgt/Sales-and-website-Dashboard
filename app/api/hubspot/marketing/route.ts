import { NextResponse } from "next/server";
import { isCompanyKey } from "@/lib/companies";
import { rangeFromQuery, resolveRange } from "@/lib/range";
import { filtersFromParams } from "@/lib/filters";
import { marketingReport } from "@/lib/hubspot/marketing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const company = p.get("company");
  if (!isCompanyKey(company)) return NextResponse.json({ error: "Unknown company" }, { status: 400 });
  try {
    const { fromMs, toMs } = resolveRange(rangeFromQuery(p));
    return NextResponse.json(await marketingReport(company, fromMs, toMs, filtersFromParams(p)));
  } catch (e) {
    console.error("[marketing]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

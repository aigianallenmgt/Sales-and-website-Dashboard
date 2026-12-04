import { NextResponse } from "next/server";
import { isCompanyKey } from "@/lib/companies";
import { rangeFromQuery, resolveRange } from "@/lib/range";
import { filtersFromParams } from "@/lib/filters";
import { getSnapshot } from "@/lib/hubspot/cache";
import { computePipeline } from "@/lib/compute/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const company = p.get("company");
  if (!isCompanyKey(company)) return NextResponse.json({ error: "Unknown company" }, { status: 400 });
  try {
    const snapshot = await getSnapshot(company);
    const { fromMs, toMs } = resolveRange(rangeFromQuery(p));
    return NextResponse.json(computePipeline(snapshot, fromMs, toMs, filtersFromParams(p)));
  } catch (e) {
    console.error("[pipeline]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

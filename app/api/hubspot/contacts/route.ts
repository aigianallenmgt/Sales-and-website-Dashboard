import { NextResponse } from "next/server";
import { isCompanyKey, COMPANIES } from "@/lib/companies";
import { rangeFromQuery, resolveRange } from "@/lib/range";
import { filtersFromParams } from "@/lib/filters";
import { getSnapshot } from "@/lib/hubspot/cache";
import { computeContactRows } from "@/lib/compute/contacts";
import { encodeRows, type ContactsResponse } from "@/lib/types";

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
    const { rows, unavailableColumns, unaffected } = computeContactRows(snapshot, fromMs, toMs, filtersFromParams(p));
    const body: ContactsResponse = {
      company: COMPANIES[company].name,
      fetchedAt: snapshot.fetchedAt,
      rangeFromMs: fromMs,
      rangeToMs: toMs,
      ...encodeRows(rows),
      unavailableColumns,
      unaffected,
    };
    return NextResponse.json(body);
  } catch (e) {
    console.error("[contacts]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

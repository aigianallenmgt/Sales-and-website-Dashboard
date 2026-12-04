// Snapshot cache. Strategy decided after measuring volumes (see HANDOFF.md):
// in-memory per server instance, 15-minute TTL, with in-flight de-duplication
// so concurrent requests share one download.
import type { CompanyKey } from "@/lib/companies";
import type { Snapshot } from "./model";
import { buildSnapshot } from "./snapshot";

export const CACHE_TTL_MS = 15 * 60 * 1000;
/** Bump when the Snapshot shape changes so dev hot-reloads don't serve an old shape. */
const SNAPSHOT_SCHEMA = 2;

interface Entry {
  schema?: number;
  snapshot?: Snapshot;
  loadedAt?: number;
  inflight?: Promise<Snapshot>;
}

// Survive Next dev hot reloads.
const g = globalThis as unknown as { __hsCache?: Map<CompanyKey, Entry> };
const store: Map<CompanyKey, Entry> = (g.__hsCache ??= new Map());

export async function getSnapshot(company: CompanyKey, opts: { force?: boolean } = {}): Promise<Snapshot> {
  let e = store.get(company) ?? {};
  if (e.schema !== SNAPSHOT_SCHEMA) e = { schema: SNAPSHOT_SCHEMA };
  store.set(company, e);
  const fresh = e.snapshot && e.loadedAt && Date.now() - e.loadedAt < CACHE_TTL_MS;
  if (fresh && !opts.force) return e.snapshot!;
  if (e.inflight) return e.inflight;

  const useMock = process.env.HUBSPOT_MOCK === "1" && process.env.NODE_ENV !== "production";
  e.inflight = (useMock ? import("./mock").then((m) => m.mockSnapshot(company)) : buildSnapshot(company))
    .then((s) => {
      e.snapshot = s;
      e.loadedAt = Date.now();
      return s;
    })
    .finally(() => {
      e.inflight = undefined;
    });

  // Stale-while-revalidate: serve the old snapshot while a refresh runs.
  if (e.snapshot && !opts.force) {
    e.inflight.catch(() => {});
    return e.snapshot;
  }
  return e.inflight;
}

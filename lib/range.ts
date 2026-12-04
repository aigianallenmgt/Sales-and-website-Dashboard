// Date-range handling shared by client and server.
// Ranges are inclusive calendar days in the server's/browser's local time,
// converted to [fromMs, toMs) epoch milliseconds.

export type RangePreset = "7d" | "30d" | "90d" | "year" | "custom";

export interface RangeState {
  preset: RangePreset;
  /** yyyy-mm-dd, only used when preset === "custom" */
  from?: string;
  to?: string;
}

export const RANGE_LABELS: Record<RangePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  year: "Year to date",
  custom: "Custom",
};

const DAY = 86_400_000;

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseISODate(s: string | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Resolve a range to epoch ms bounds: from inclusive, to exclusive. */
export function resolveRange(r: RangeState, now = new Date()): { fromMs: number; toMs: number } {
  const tomorrow = startOfDay(now).getTime() + DAY;
  switch (r.preset) {
    case "7d":
      return { fromMs: tomorrow - 7 * DAY, toMs: tomorrow };
    case "30d":
      return { fromMs: tomorrow - 30 * DAY, toMs: tomorrow };
    case "90d":
      return { fromMs: tomorrow - 90 * DAY, toMs: tomorrow };
    case "year":
      return { fromMs: new Date(now.getFullYear(), 0, 1).getTime(), toMs: tomorrow };
    case "custom": {
      const f = parseISODate(r.from);
      const t = parseISODate(r.to);
      if (!f || !t) return { fromMs: tomorrow - 30 * DAY, toMs: tomorrow };
      const [a, b] = f <= t ? [f, t] : [t, f];
      return { fromMs: a.getTime(), toMs: b.getTime() + DAY };
    }
  }
}

export function rangeToQuery(r: RangeState): string {
  const p = new URLSearchParams({ range: r.preset });
  if (r.preset === "custom") {
    if (r.from) p.set("from", r.from);
    if (r.to) p.set("to", r.to);
  }
  return p.toString();
}

export function rangeFromQuery(p: URLSearchParams): RangeState {
  const preset = p.get("range") as RangePreset | null;
  if (preset && preset in RANGE_LABELS) {
    return { preset, from: p.get("from") ?? undefined, to: p.get("to") ?? undefined };
  }
  return { preset: "30d" };
}

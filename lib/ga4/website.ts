// Website view: GA4 reports for the top area (date range) and the
// 12-month weekly trend (bottom area, independent of the date range).
import type { CompanyKey } from "@/lib/companies";
import { groupFilters, WEBSITE_FIELDS, isWebsiteField, type Filter, type WebsiteField } from "@/lib/filters";
import { toISODate } from "@/lib/range";
import type { BarItem } from "@/lib/types";
import { ga4Property, runReports, type FilterExpression, type RunReportResponse } from "./client";

import { PERCENT_METRICS, WEBSITE_METRICS, type TrendResponse, type WebsiteMetric, type WebsiteResponse } from "./shared";
export * from "./shared";

// ---------- helpers ----------
const DAY = 86_400_000;

function filterExpression(filters: Pick<Filter, "field" | "value">[], exclude?: WebsiteField): FilterExpression | undefined {
  const groups = groupFilters(filters.filter((f) => isWebsiteField(f.field) && f.field !== exclude));
  const expressions: FilterExpression[] = [...groups].map(([field, values]) => ({
    filter: { fieldName: WEBSITE_FIELDS[field as WebsiteField], inListFilter: { values: [...values], caseSensitive: true } },
  }));
  if (!expressions.length) return undefined;
  return expressions.length === 1 ? expressions[0] : { andGroup: { expressions } };
}

function and(a: FilterExpression | undefined, b: FilterExpression): FilterExpression {
  return a ? { andGroup: { expressions: [a, b] } } : b;
}

const num = (v: string | undefined) => (v === undefined || v === "" ? null : Number(v));

function prettyLabel(field: WebsiteField, v: string): string {
  if (!v) return "(not set)";
  if (field === "device") return v[0].toUpperCase() + v.slice(1);
  return v;
}

function bars(r: RunReportResponse, field: WebsiteField): BarItem[] {
  return (r.rows ?? []).map((row) => {
    const v = row.dimensionValues?.[0]?.value ?? "";
    return { value: v, label: prettyLabel(field, v), count: num(row.metricValues?.[0]?.value) ?? 0 };
  });
}

// Small in-memory cache (15 min) to spare GA4 quota.
const TTL = 15 * 60 * 1000;
const g = globalThis as unknown as { __ga4Cache?: Map<string, { exp: number; value: unknown }> };
const cache = (g.__ga4Cache ??= new Map());
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value as T;
  const value = await fn();
  cache.set(key, { exp: Date.now() + TTL, value });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return value;
}

// ---------- top area ----------
export async function websiteReport(
  company: CompanyKey,
  fromMs: number,
  toMs: number,
  filters: Pick<Filter, "field" | "value">[],
): Promise<WebsiteResponse> {
  const property = ga4Property(company);
  const dateRanges = [{ startDate: toISODate(new Date(fromMs)), endDate: toISODate(new Date(toMs - DAY)) }];
  const key = JSON.stringify(["top", company, dateRanges, filters]);
  return cached(key, async () => {
    const dimReport = (field: WebsiteField, metric: "sessions" | "screenPageViews") => ({
      dateRanges,
      dimensions: [{ name: WEBSITE_FIELDS[field] }],
      metrics: [{ name: metric }],
      // Each chart ignores filters on its own dimension, so other values stay visible (faded).
      dimensionFilter: filterExpression(filters, field),
      orderBys: [{ metric: { metricName: metric }, desc: true }],
      limit: "10",
    });
    const [kpi, pages, devices, browsers, sources, countries] = await runReports(property, [
      {
        dateRanges,
        metrics: (Object.keys(WEBSITE_METRICS) as WebsiteMetric[]).map((name) => ({ name })),
        dimensionFilter: filterExpression(filters),
      },
      dimReport("page", "screenPageViews"),
      dimReport("device", "sessions"),
      dimReport("browser", "sessions"),
      dimReport("source", "sessions"),
      dimReport("country", "sessions"),
    ]);
    const mv = kpi.rows?.[0]?.metricValues;
    const kpis = Object.fromEntries(
      (Object.keys(WEBSITE_METRICS) as WebsiteMetric[]).map((m, i) => [m, mv ? num(mv[i]?.value) : m === "bounceRate" ? null : 0]),
    ) as Record<WebsiteMetric, number | null>;
    return {
      fetchedAt: new Date().toISOString(),
      rangeFromMs: fromMs,
      rangeToMs: toMs,
      kpis,
      pages: bars(pages, "page"),
      devices: bars(devices, "device"),
      browsers: bars(browsers, "browser"),
      sources: bars(sources, "source"),
      countries: bars(countries, "country"),
    };
  });
}

// ---------- 12-month weekly trend ----------
/** ISO week key "YYYYWW" (GA4 isoYearIsoWeek format) and Monday of that week. */
function isoWeek(d: Date): { key: string; monday: Date } {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dow = t.getUTCDay() || 7; // Mon=1..Sun=7
  const monday = new Date(t.getTime() - (dow - 1) * DAY);
  const thursday = new Date(t.getTime() + (4 - dow) * DAY);
  const year = thursday.getUTCFullYear();
  const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY + 1) / 7);
  return { key: `${year}${String(week).padStart(2, "0")}`, monday };
}

export async function trendReport(
  company: CompanyKey,
  metrics: WebsiteMetric[],
  breakdown: WebsiteField | null,
  filters: Pick<Filter, "field" | "value">[],
  now = new Date(),
): Promise<TrendResponse> {
  const property = ga4Property(company);
  // Always the last 12 months counted from today (never the date-range filter).
  const start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1);
  const dateRanges = [{ startDate: toISODate(start), endDate: toISODate(now) }];
  const weekKeys: string[] = [];
  const weeks: string[] = [];
  for (let d = isoWeek(start).monday; d.getTime() <= now.getTime(); d = new Date(d.getTime() + 7 * DAY)) {
    const w = isoWeek(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    weekKeys.push(w.key);
    weeks.push(`${w.monday.getUTCFullYear()}-${String(w.monday.getUTCMonth() + 1).padStart(2, "0")}-${String(w.monday.getUTCDate()).padStart(2, "0")}`);
  }
  const ms = breakdown ? metrics.slice(0, 1) : metrics;
  const key = JSON.stringify(["trend", company, dateRanges, ms, breakdown, filters]);

  return cached(key, async () => {
    const base = filterExpression(filters);
    const toValues = (rows: RunReportResponse["rows"], metricIdx: number, matchDim?: string) => {
      const byWeek = new Map<string, number | null>();
      for (const r of rows ?? []) {
        const dims = r.dimensionValues ?? [];
        if (matchDim !== undefined && dims[1]?.value !== matchDim) continue;
        byWeek.set(dims[0]?.value ?? "", num(r.metricValues?.[metricIdx]?.value));
      }
      // Weeks with no data: 0 for counts, null (gap) for rates.
      return weekKeys.map((k) => (byWeek.has(k) ? byWeek.get(k)! : PERCENT_METRICS.includes(ms[metricIdx]) ? null : 0));
    };

    if (!breakdown) {
      const [r] = await runReports(property, [
        {
          dateRanges,
          dimensions: [{ name: "isoYearIsoWeek" }],
          metrics: ms.map((name) => ({ name })),
          dimensionFilter: base,
          limit: "100",
        },
      ]);
      return {
        fetchedAt: new Date().toISOString(),
        weeks,
        metrics: ms,
        breakdown: null,
        series: ms.map((m, i) => ({ key: m, label: WEBSITE_METRICS[m], metric: m, values: toValues(r.rows, i) })),
      };
    }

    // Top 5 values of the breakdown dimension over the 12 months (rates ranked by visits).
    const dim = WEBSITE_FIELDS[breakdown];
    const metric = ms[0];
    const rankBy = PERCENT_METRICS.includes(metric) ? "sessions" : metric;
    const [top] = await runReports(property, [
      {
        dateRanges,
        dimensions: [{ name: dim }],
        metrics: [{ name: rankBy }],
        dimensionFilter: base,
        orderBys: [{ metric: { metricName: rankBy }, desc: true }],
        limit: "5",
      },
    ]);
    const topValues = (top.rows ?? []).map((r) => r.dimensionValues?.[0]?.value ?? "");
    if (!topValues.length) return { fetchedAt: new Date().toISOString(), weeks, metrics: ms, breakdown, series: [] };
    const [r] = await runReports(property, [
      {
        dateRanges,
        dimensions: [{ name: "isoYearIsoWeek" }, { name: dim }],
        metrics: [{ name: metric }],
        dimensionFilter: and(base, { filter: { fieldName: dim, inListFilter: { values: topValues, caseSensitive: true } } }),
        limit: "1000",
      },
    ]);
    return {
      fetchedAt: new Date().toISOString(),
      weeks,
      metrics: ms,
      breakdown,
      series: topValues.map((v) => ({
        key: `${breakdown}:${v}`,
        label: prettyLabel(breakdown, v),
        metric,
        field: breakdown,
        value: v,
        values: toValues(r.rows, 0, v),
      })),
    };
  });
}

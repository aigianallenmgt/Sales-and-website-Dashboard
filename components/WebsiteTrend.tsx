"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CompanyKey } from "@/lib/companies";
import { FILTER_FIELD_LABELS, filtersToParams, isSelected, isWebsiteField, type Filter, type WebsiteField } from "@/lib/filters";
import { fmtInt, fmtPct } from "@/lib/format";
import { PERCENT_METRICS, WEBSITE_METRICS, type TrendResponse, type WebsiteMetric } from "@/lib/ga4/shared";
import { useJson } from "@/lib/useJson";
import { SERIES } from "./charts/palette";

const BREAKDOWNS: (WebsiteField | "none")[] = ["none", "page", "device", "browser", "source", "country"];
const METRICS = Object.keys(WEBSITE_METRICS) as WebsiteMetric[];

interface Props {
  company: CompanyKey;
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

/**
 * Bottom area of the Website view: weekly points over the last 12 months from
 * today. Never affected by the date-range filter; click-to-filter applies.
 */
export default function WebsiteTrend({ company, filters, onFilter }: Props) {
  const [metrics, setMetrics] = useState<WebsiteMetric[]>(["sessions"]);
  const [breakdown, setBreakdown] = useState<WebsiteField | "none">("none");

  const websiteFilters = useMemo(() => filters.filter((f) => isWebsiteField(f.field)), [filters]);
  const url = useMemo(() => {
    const p = new URLSearchParams({ company, metrics: metrics.join(",") });
    if (breakdown !== "none") p.set("breakdown", breakdown);
    filtersToParams(websiteFilters, p);
    return `/api/ga4/trend?${p}`;
  }, [company, metrics, breakdown, websiteFilters]);
  const { data, loading, error } = useJson<TrendResponse>(url, company);

  // Metric selector: several metrics with "None"; a single metric with a breakdown.
  function toggleMetric(m: WebsiteMetric) {
    if (breakdown !== "none") return setMetrics([m]);
    setMetrics((cur) => (cur.includes(m) ? (cur.length > 1 ? cur.filter((x) => x !== m) : cur) : [...cur, m]));
  }
  function pickBreakdown(b: WebsiteField | "none") {
    setBreakdown(b);
    if (b !== "none") setMetrics((cur) => [cur[0]]);
  }

  const rows = useMemo(
    () =>
      (data?.weeks ?? []).map((w, i) => {
        const row: Record<string, string | number | null> = { week: w };
        for (const s of data!.series) row[s.key] = s.values[i];
        return row;
      }),
    [data],
  );
  const shown = data?.series ?? [];
  const hasPct = shown.some((s) => PERCENT_METRICS.includes(s.metric));
  const hasAbs = shown.some((s) => !PERCENT_METRICS.includes(s.metric));
  const dual = hasPct && hasAbs; // percentage + absolute → percentage on a right-hand axis
  const anySel = data?.breakdown ? filters.some((f) => f.field === data.breakdown) : false;
  const colorOf = (i: number, s: TrendResponse["series"][number]) =>
    anySel && s.field && s.value !== undefined && !isSelected(filters, s.field, s.value) ? SERIES.grey : SERIES.list[i % SERIES.list.length];
  const fmtWeek = (w: string) => new Date(`${w}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <div className="trend">
      <div className="trend-toolbar">
        <strong>Last 12 months</strong>
        <span className="muted">weekly</span>
        <div className="seg seg-sm" role="group" aria-label="Metric">
          {METRICS.map((m) => (
            <button key={m} aria-pressed={metrics.includes(m)} onClick={() => toggleMetric(m)}>
              {WEBSITE_METRICS[m]}
            </button>
          ))}
        </div>
        <label className="muted">
          Break down by{" "}
          <select className="mini-select" value={breakdown} onChange={(e) => pickBreakdown(e.target.value as WebsiteField | "none")}>
            {BREAKDOWNS.map((b) => (
              <option key={b} value={b}>
                {b === "none" ? "None" : FILTER_FIELD_LABELS[b]}
              </option>
            ))}
          </select>
        </label>
        {loading && <span className="muted">Loading…</span>}
      </div>
      {error ? (
        <div className="error-box">Could not load Google Analytics data: {error}</div>
      ) : (
        <div className="trend-body">
          <div className="trend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: dual ? 8 : 16, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#eeeeee" vertical={false} />
                <XAxis dataKey="week" tickFormatter={fmtWeek} tick={{ fontSize: 11 }} minTickGap={24} stroke="#b5b5b5" />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11 }}
                  stroke="#b5b5b5"
                  width={52}
                  tickFormatter={(v) => (hasAbs ? fmtInt(v) : fmtPct(v))}
                  domain={hasAbs ? [0, "auto"] : [0, 1]}
                />
                {dual && (
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} stroke="#b5b5b5" width={44} tickFormatter={(v) => fmtPct(v)} domain={[0, 1]} />
                )}
                <Tooltip
                  labelFormatter={(w) => `Week of ${fmtWeek(String(w))}`}
                  formatter={(v, name) => {
                    const s = shown.find((x) => x.key === name);
                    const val = v === null || v === undefined ? "—" : s && PERCENT_METRICS.includes(s.metric) ? fmtPct(Number(v)) : fmtInt(Number(v));
                    return [val, s?.label ?? String(name)];
                  }}
                />
                {shown.map((s, i) => {
                  const c = colorOf(i, s);
                  const pct = PERCENT_METRICS.includes(s.metric);
                  return (
                    <Line
                      key={s.key}
                      dataKey={s.key}
                      name={s.key}
                      yAxisId={dual && pct ? "right" : "left"}
                      stroke={c.stroke}
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: c.fill, stroke: c.stroke }}
                      activeDot={{ r: 4, fill: c.fill, stroke: c.stroke }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="trend-legend">
            {shown.map((s, i) => {
              const c = colorOf(i, s);
              const clickable = !!s.field && s.value !== undefined;
              const sel = clickable && isSelected(filters, s.field!, s.value!);
              return (
                <li key={s.key}>
                  <button
                    className={`legend-btn${sel ? " selected" : ""}${anySel && !sel ? " faded" : ""}`}
                    disabled={!clickable}
                    onClick={() => clickable && onFilter({ field: s.field!, value: s.value!, label: s.label })}
                    title={clickable ? `Filter by ${s.label}` : s.label}
                  >
                    <span className="swatch" style={{ background: c.fill, borderColor: c.stroke }} />
                    <span className="legend-text">{s.label}</span>
                    {dual && <span className="muted">{PERCENT_METRICS.includes(s.metric) ? "(right axis)" : "(left axis)"}</span>}
                  </button>
                </li>
              );
            })}
            {data && shown.length === 0 && <li className="muted">No data in the last 12 months.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

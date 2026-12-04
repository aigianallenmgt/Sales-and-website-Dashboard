"use client";

import { isSelected, type Filter } from "@/lib/filters";
import { fmtMoneyCompact, fmtPct } from "@/lib/format";
import type { IndustryPerformance as Row } from "@/lib/types";

interface Props {
  rows: Row[];
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

/** Won revenue (green bar) and win rate (blue bar) per industry, deals closed in range. */
export default function IndustryPerformance({ rows, filters, onFilter }: Props) {
  if (!rows.length) return <div className="placeholder small">No deals closed in this range.</div>;
  const maxRev = Math.max(1, ...rows.map((r) => r.wonRevenue));
  const anySelected = filters.some((f) => f.field === "industry");
  return (
    <div className="perf">
      <div className="perf-head">
        <span />
        <span>Won revenue</span>
        <span>Win rate</span>
      </div>
      <ul className="barlist">
        {rows.map((r) => {
          const sel = isSelected(filters, "industry", r.value);
          const faded = anySelected && !sel;
          return (
            <li key={r.value || "__none"}>
              <button
                className={`perf-row${sel ? " selected" : ""}${faded ? " faded" : ""}`}
                onClick={() => onFilter({ field: "industry", value: r.value, label: r.label })}
                title={`${r.label}: ${r.won} won, ${r.lost} lost`}
              >
                <span className="barlist-label">{r.label}</span>
                <span className="perf-cell">
                  <span className="barlist-track">
                    <span className={`bar c-${faded ? "grey" : "green"}`} style={{ width: `${(r.wonRevenue / maxRev) * 100}%` }} />
                  </span>
                  <span className="barlist-value">{fmtMoneyCompact(r.wonRevenue)}</span>
                </span>
                <span className="perf-cell">
                  <span className="barlist-track">
                    <span className={`bar c-${faded ? "grey" : "blue"}`} style={{ width: `${(r.winRate ?? 0) * 100}%` }} />
                  </span>
                  <span className="barlist-value">
                    {fmtPct(r.winRate)} <span className="barlist-extra">({r.won}/{r.won + r.lost})</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

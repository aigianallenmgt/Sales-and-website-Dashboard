"use client";

import { isSelected, type Filter } from "@/lib/filters";
import { fmtInt } from "@/lib/format";
import type { ActivityRow } from "@/lib/types";
import type { DataColor } from "./BarList";

interface Props {
  rows: ActivityRow[];
  emailsAvailable: boolean;
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

const COLS: { key: keyof Omit<ActivityRow, "ownerId" | "label">; label: string; color: DataColor }[] = [
  { key: "emailsSent", label: "Emails sent", color: "blue" },
  { key: "connected", label: "Connected calls", color: "green" },
  { key: "unconnected", label: "Unconnected calls", color: "red" },
  { key: "unknown", label: "Unknown outcome", color: "yellow" },
];

/** One row per salesperson; four bars, each scaled to its own column maximum. */
export default function SalesActivity({ rows, emailsAvailable, filters, onFilter }: Props) {
  if (!rows.length) return <div className="placeholder small">No users with a Sales seat.</div>;
  const max = Object.fromEntries(COLS.map((c) => [c.key, Math.max(1, ...rows.map((r) => r[c.key]))]));
  const anySelected = filters.some((f) => f.field === "owner");
  return (
    <div className="activity">
      <div className="activity-head">
        <span />
        {COLS.map((c) => (
          <span key={c.key} className="legend">
            <span className={`swatch c-${c.color}`} />
            {c.label}
          </span>
        ))}
      </div>
      <ul className="barlist">
        {rows.map((r) => {
          const sel = isSelected(filters, "owner", r.ownerId);
          const faded = anySelected && !sel;
          return (
            <li key={r.ownerId}>
              <button
                className={`activity-row${sel ? " selected" : ""}${faded ? " faded" : ""}`}
                onClick={() => onFilter({ field: "owner", value: r.ownerId, label: r.label })}
                title={r.label}
              >
                <span className="barlist-label">{r.label}</span>
                {COLS.map((c) =>
                  c.key === "emailsSent" && !emailsAvailable ? (
                    <span key={c.key} className="perf-cell na" title="Logged emails are not readable: missing HubSpot scope">
                      N/A
                    </span>
                  ) : (
                    <span key={c.key} className="perf-cell">
                      <span className="barlist-track">
                        <span
                          className={`bar c-${faded ? "grey" : c.color}`}
                          style={{ width: `${(r[c.key] / max[c.key]) * 100}%`, display: r[c.key] ? "block" : "none" }}
                        />
                      </span>
                      <span className="barlist-value">{fmtInt(r[c.key])}</span>
                    </span>
                  ),
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

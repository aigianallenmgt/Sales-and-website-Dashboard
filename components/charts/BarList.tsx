"use client";

import { isSelected, type Filter, type FilterField } from "@/lib/filters";
import { fmtInt } from "@/lib/format";
import type { BarItem } from "@/lib/types";

export type DataColor = "blue" | "green" | "red" | "orange" | "yellow";

interface Props {
  items: BarItem[];
  field: FilterField;
  filters: Filter[];
  onFilter: (f: Filter) => void;
  color: DataColor;
  format?: (n: number) => string;
  empty?: string;
}

/**
 * Horizontal bar list. Every value is clickable and toggles a filter.
 * When a value of this concept is selected, it keeps its colour and the
 * other values fade to grey.
 */
export default function BarList({ items, field, filters, onFilter, color, format = (n) => fmtInt(n), empty = "No data" }: Props) {
  if (!items.length) return <div className="placeholder small">{empty}</div>;
  const max = Math.max(1, ...items.map((i) => i.count));
  const anySelected = filters.some((f) => f.field === field);
  return (
    <ul className="barlist">
      {items.map((it) => {
        const sel = isSelected(filters, field, it.value);
        const faded = anySelected && !sel;
        return (
          <li key={it.value || "__none"}>
            <button
              className={`barlist-row${sel ? " selected" : ""}${faded ? " faded" : ""}`}
              onClick={() => onFilter({ field, value: it.value, label: it.label })}
              title={`${it.label}: ${format(it.count)}${it.extra ? ` (${it.extra})` : ""}`}
            >
              <span className="barlist-label">{it.label}</span>
              <span className="barlist-track">
                <span className={`bar c-${faded ? "grey" : color}`} style={{ width: `${(it.count / max) * 100}%` }} />
              </span>
              <span className="barlist-value">
                {format(it.count)}
                {it.extra && <span className="barlist-extra"> · {it.extra}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

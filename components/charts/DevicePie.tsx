"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { isSelected, type Filter } from "@/lib/filters";
import { fmtInt, fmtPct } from "@/lib/format";
import type { BarItem } from "@/lib/types";
import { SERIES } from "./palette";

interface Props {
  items: BarItem[];
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

/** Visits by device. Slices and legend entries are clickable (device filter). */
export default function DevicePie({ items, filters, onFilter }: Props) {
  if (!items.length) return <div className="placeholder small">No visits in this range.</div>;
  const total = items.reduce((t, i) => t + i.count, 0) || 1;
  const anySel = filters.some((f) => f.field === "device");
  const colorOf = (i: number, v: string) => (anySel && !isSelected(filters, "device", v) ? SERIES.grey : SERIES.list[i % SERIES.list.length]);
  const toggle = (it: BarItem) => onFilter({ field: "device", value: it.value, label: it.label });

  return (
    <div className="pie-wrap">
      <div className="pie-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="count"
              nameKey="label"
              innerRadius="45%"
              outerRadius="90%"
              isAnimationActive={false}
              onClick={(_, i) => toggle(items[i])}
              cursor="pointer"
            >
              {items.map((it, i) => (
                <Cell key={it.value} fill={colorOf(i, it.value).fill} stroke={colorOf(i, it.value).stroke} strokeWidth={1.5} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => [`${fmtInt(Number(v))} visits`, ""]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="pie-legend">
        {items.map((it, i) => {
          const sel = isSelected(filters, "device", it.value);
          const c = colorOf(i, it.value);
          return (
            <li key={it.value}>
              <button className={`legend-btn${sel ? " selected" : ""}${anySel && !sel ? " faded" : ""}`} onClick={() => toggle(it)}>
                <span className="swatch" style={{ background: c.fill, borderColor: c.stroke }} />
                <span>{it.label}</span>
                <span className="barlist-value">
                  {fmtInt(it.count)} <span className="barlist-extra">({fmtPct(it.count / total)})</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { isSelected, type Filter } from "@/lib/filters";
import { fmtInt, fmtPct } from "@/lib/format";
import type { FunnelPipeline } from "@/lib/types";

interface Props {
  pipelines: FunnelPipeline[];
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

/** Stage-to-stage conversion for deals created in the range, from stage-entry history. */
export default function Funnel({ pipelines, filters, onFilter }: Props) {
  const [pid, setPid] = useState<string | null>(null);
  // Default: the pipeline with the largest cohort.
  useEffect(() => {
    if (!pid || !pipelines.some((p) => p.id === pid)) {
      const best = [...pipelines].sort((a, b) => b.cohort - a.cohort)[0];
      setPid(best?.id ?? null);
    }
  }, [pipelines, pid]);
  const p = pipelines.find((x) => x.id === pid) ?? pipelines[0];
  if (!p) return <div className="placeholder small">No pipelines</div>;
  const max = Math.max(1, ...p.stages.map((s) => s.reached));
  const anySelected = filters.some((f) => f.field === "dealStage");

  return (
    <div className="funnel">
      {pipelines.length > 1 && (
        <select className="mini-select" value={p.id} onChange={(e) => setPid(e.target.value)} aria-label="Pipeline">
          {pipelines.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label} ({x.cohort})
            </option>
          ))}
        </select>
      )}
      {p.cohort === 0 ? (
        <div className="placeholder small">No deals created in this range in this pipeline.</div>
      ) : (
        <ul className="barlist">
          {p.stages.map((s) => {
            const sel = isSelected(filters, "dealStage", s.id);
            const faded = anySelected && !sel;
            return (
              <li key={s.id}>
                {s.conversion !== null && (
                  <div className="funnel-conv" title="Conversion from the previous stage">
                    ↓ {fmtPct(s.conversion)}
                  </div>
                )}
                <button
                  className={`barlist-row${sel ? " selected" : ""}${faded ? " faded" : ""}`}
                  onClick={() => onFilter({ field: "dealStage", value: s.id, label: s.label })}
                  title={`${s.label}: ${s.reached} of ${p.cohort} deals reached this stage`}
                >
                  <span className="barlist-label">{s.label}</span>
                  <span className="barlist-track">
                    <span className={`bar c-${faded ? "grey" : "blue"}`} style={{ width: `${(s.reached / max) * 100}%` }} />
                  </span>
                  <span className="barlist-value">{fmtInt(s.reached)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

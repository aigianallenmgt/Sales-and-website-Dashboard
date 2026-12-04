"use client";

import { FILTER_FIELD_LABELS, type Filter } from "@/lib/filters";

interface Props {
  filters: Filter[];
  onRemove: (f: Filter) => void;
  onClear: () => void;
}

export default function FilterBar({ filters, onRemove, onClear }: Props) {
  if (filters.length === 0) return null;
  return (
    <div className="filter-bar" aria-label="Active filters">
      {filters.map((f) => (
        <span className="chip" key={`${f.field}:${f.value}`}>
          <span>
            {FILTER_FIELD_LABELS[f.field]}: <strong>{f.label}</strong>
          </span>
          <button aria-label={`Remove filter ${f.label}`} onClick={() => onRemove(f)}>
            ×
          </button>
        </span>
      ))}
      <button className="clear-filters" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}

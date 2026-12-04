"use client";

import { FILTER_FIELD_LABELS, type FilterField } from "@/lib/filters";

/** Shown when active filters cannot be applied to a block's data. */
export function UnaffectedNote({ fields }: { fields: FilterField[] }) {
  if (!fields.length) return null;
  return (
    <div className="unaffected" title={fields.map((f) => FILTER_FIELD_LABELS[f]).join(", ")}>
      Not affected by this filter: {fields.map((f) => FILTER_FIELD_LABELS[f]).join(", ")}
    </div>
  );
}

interface Props {
  title: string;
  subtitle?: string;
  unaffected?: FilterField[];
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export default function Panel({ title, subtitle, unaffected = [], right, children, className }: Props) {
  return (
    <section className={`panel chart-panel${className ? ` ${className}` : ""}`}>
      <header className="panel-head">
        <div>
          <h3 className="panel-title">{title}</h3>
          {subtitle && <div className="panel-sub">{subtitle}</div>}
        </div>
        {right}
      </header>
      <UnaffectedNote fields={unaffected} />
      <div className="panel-body">{children}</div>
    </section>
  );
}

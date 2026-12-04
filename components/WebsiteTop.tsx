"use client";

import type { Filter } from "@/lib/filters";
import { fmtInt, fmtPct } from "@/lib/format";
import type { WebsiteResponse } from "@/lib/ga4/shared";
import Panel from "./charts/Panel";
import BarList from "./charts/BarList";
import DevicePie from "./charts/DevicePie";

interface Props {
  data: WebsiteResponse;
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-sub">In date range</div>
    </div>
  );
}

export default function WebsiteTop({ data, filters, onFilter }: Props) {
  const k = data.kpis;
  return (
    <>
      <div className="kpi-grid">
        <Kpi label="Visits (sessions)" value={fmtInt(k.sessions)} />
        <Kpi label="Unique visitors (total users)" value={fmtInt(k.totalUsers)} />
        <Kpi label="Pageviews" value={fmtInt(k.screenPageViews)} />
        <Kpi label="Bounce rate" value={fmtPct(k.bounceRate)} />
      </div>
      <div className="chart-grid">
        <Panel title="Pageviews per page" subtitle="Top 10 pages">
          <BarList items={data.pages} field="page" filters={filters} onFilter={onFilter} color="blue" empty="No pageviews in this range." />
        </Panel>
        <Panel title="Devices" subtitle="Visits">
          <DevicePie items={data.devices} filters={filters} onFilter={onFilter} />
        </Panel>
        <Panel title="Browsers" subtitle="Visits · top 10">
          <BarList items={data.browsers} field="browser" filters={filters} onFilter={onFilter} color="orange" empty="No visits in this range." />
        </Panel>
        <Panel title="Top sources" subtitle="Visits · session source · top 10">
          <BarList items={data.sources} field="source" filters={filters} onFilter={onFilter} color="green" empty="No visits in this range." />
        </Panel>
        <Panel title="Geography" subtitle="Visits by country · top 10">
          <BarList items={data.countries} field="country" filters={filters} onFilter={onFilter} color="yellow" empty="No visits in this range." />
        </Panel>
      </div>
    </>
  );
}

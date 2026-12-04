"use client";

import type { Filter } from "@/lib/filters";
import { fmtDays, fmtInt, fmtMoneyCompact, fmtPct } from "@/lib/format";
import type { Kpi, PipelineResponse } from "@/lib/types";
import Panel, { UnaffectedNote } from "./charts/Panel";
import BarList from "./charts/BarList";
import Funnel from "./charts/Funnel";
import IndustryPerformance from "./charts/IndustryPerformance";

function KpiCard({ label, kpi, format }: { label: string; kpi: Kpi; format: (v: number | null) => string }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{format(kpi.value)}</div>
      {kpi.sub && <div className="kpi-sub">{kpi.sub}</div>}
      <UnaffectedNote fields={kpi.unaffected} />
    </div>
  );
}

interface Props {
  data: PipelineResponse;
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

export default function PipelineTop({ data, filters, onFilter }: Props) {
  const k = data.kpis;
  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Weighted pipeline" kpi={k.weightedPipeline} format={fmtMoneyCompact} />
        <KpiCard label="Open deals value" kpi={k.openDealsValue} format={fmtMoneyCompact} />
        <KpiCard label="Closed-won revenue" kpi={k.closedWonRevenue} format={fmtMoneyCompact} />
        <KpiCard label="Companies in pipeline" kpi={k.companiesInPipeline} format={fmtInt} />
        <KpiCard label="Win rate" kpi={k.winRate} format={fmtPct} />
        <KpiCard label="Sales velocity" kpi={k.salesVelocityDays} format={fmtDays} />
        <KpiCard label="Avg deal size · New Business" kpi={k.avgDealNew} format={fmtMoneyCompact} />
        <KpiCard label="Avg deal size · Existing Business" kpi={k.avgDealExisting} format={fmtMoneyCompact} />
      </div>

      <div className="chart-grid">
        <Panel title="Stage-to-stage conversion" subtitle="Deals created in range · from stage history" unaffected={data.funnel.unaffected}>
          <Funnel pipelines={data.funnel.data} filters={filters} onFilter={onFilter} />
        </Panel>
        <Panel title="Companies by Industry" subtitle="Current" unaffected={data.companiesByIndustry.unaffected}>
          <BarList items={data.companiesByIndustry.data} field="industry" filters={filters} onFilter={onFilter} color="orange" />
        </Panel>
        <Panel title="Contacts by Lead Status" subtitle="Current" unaffected={data.contactsByLeadStatus.unaffected}>
          <BarList items={data.contactsByLeadStatus.data} field="leadStatus" filters={filters} onFilter={onFilter} color="yellow" />
        </Panel>
        <Panel title="Contacts by Owner" subtitle="Current" unaffected={data.contactsByOwner.unaffected}>
          <BarList items={data.contactsByOwner.data} field="owner" filters={filters} onFilter={onFilter} color="blue" />
        </Panel>
        <Panel
          title="Performance by Industry"
          subtitle="Deals closed in range · industry of the deal's company"
          unaffected={data.industryPerformance.unaffected}
        >
          <IndustryPerformance rows={data.industryPerformance.data} filters={filters} onFilter={onFilter} />
        </Panel>
        <Panel title="Segment lists" subtitle="Contacts matching filters · HubSpot list size" unaffected={data.lists.unaffected}>
          <BarList
            items={data.lists.data}
            field="list"
            filters={filters}
            onFilter={onFilter}
            color="green"
            empty="No contact lists (or the crm.lists.read scope is missing)."
          />
        </Panel>
      </div>
    </>
  );
}

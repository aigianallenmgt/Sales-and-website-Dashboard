"use client";

import { isSelected, type Filter } from "@/lib/filters";
import { fmtDays, fmtInt, fmtMoneyCompact, fmtPct } from "@/lib/format";
import type { Kpi, PipelineResponse } from "@/lib/types";
import Panel, { UnaffectedNote } from "./charts/Panel";
import BarList from "./charts/BarList";
import Funnel from "./charts/Funnel";
import IndustryPerformance from "./charts/IndustryPerformance";
import SalesActivity from "./charts/SalesActivity";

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

/** Active vs Inactive accounts: both values clickable (accountStatus filter). Last 90 days from today. */
function AccountsKpi({ data, filters, onFilter }: { data: PipelineResponse["accounts"]; filters: Filter[]; onFilter: (f: Filter) => void }) {
  const anySel = filters.some((f) => f.field === "accountStatus");
  const item = (value: "Active" | "Inactive", n: number, color: "green" | "red") => {
    const sel = isSelected(filters, "accountStatus", value);
    const faded = anySel && !sel;
    return (
      <button
        className={`acct${sel ? " selected" : ""}${faded ? " faded" : ""}`}
        onClick={() => onFilter({ field: "accountStatus", value, label: value })}
        title={`${value} accounts: ${n}`}
      >
        <span className={`swatch c-${faded ? "grey" : color}`} />
        <span className="acct-label">{value}</span>
        <span className="acct-value">{fmtInt(n)}</span>
      </button>
    );
  };
  return (
    <div className="kpi kpi-wide">
      <div className="kpi-label">Active vs Inactive accounts · Last 90 days</div>
      <div className="acct-row">
        {item("Active", data.data.active, "green")}
        {item("Inactive", data.data.inactive, "red")}
      </div>
      <div className="kpi-sub">
        Active = a contact replied to an email or had a connected call
        {!data.emailsAvailable && " · email replies unavailable (missing scope): calls only"}
      </div>
      <UnaffectedNote fields={data.unaffected} />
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
        <AccountsKpi data={data.accounts} filters={filters} onFilter={onFilter} />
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
        <Panel
          className="span-all"
          title="Activity per salesperson"
          subtitle={`Logged emails and calls in range · ${data.activity.salesSeatsAvailable ? "users with a Sales seat" : "all owners (Sales seats unavailable)"}`}
          unaffected={data.activity.unaffected}
        >
          <SalesActivity rows={data.activity.data} emailsAvailable={data.activity.emailsAvailable} filters={filters} onFilter={onFilter} />
        </Panel>
      </div>
    </>
  );
}

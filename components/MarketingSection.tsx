"use client";

import { isSelected, type Filter } from "@/lib/filters";
import { fmtInt, fmtMoney, fmtMoneyCompact, fmtPct } from "@/lib/format";
import { ATTRIBUTION_LABELS, type MarketingResponse } from "@/lib/hubspot/marketingShared";
import Panel, { UnaffectedNote } from "./charts/Panel";
import BarList from "./charts/BarList";

const pct2 = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(2)}%`);

interface Props {
  data: MarketingResponse | null;
  error: string | null;
  loading: boolean;
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

export default function MarketingSection({ data, error, loading, filters, onFilter }: Props) {
  const model = data ? (ATTRIBUTION_LABELS[data.attributionModel] ?? data.attributionModel) : "";
  return (
    <section className="section">
      <h2 className="section-title">Marketing email</h2>
      {error && <div className="error-box">Could not load marketing email data: {error}</div>}
      {!data && loading && <p className="placeholder small">Loading marketing email…</p>}
      {data && (
        <>
          <div className="kpi-grid">
            <div className="kpi">
              <div className="kpi-label">CTOR (click-to-open rate)</div>
              <div className="kpi-value">{fmtPct(data.kpis.ctor)}</div>
              <div className="kpi-sub">Unique clicks ÷ unique opens · {data.kpis.emailsSent} emails published in range · lifetime stats</div>
              <UnaffectedNote fields={data.unaffected} />
            </div>
            <div className="kpi">
              <div className="kpi-label">Unsubscribe rate</div>
              <div className="kpi-value">{pct2(data.kpis.unsubscribeRate)}</div>
              <div className="kpi-sub">Unsubscribed ÷ delivered · emails published in range</div>
              <UnaffectedNote fields={data.unaffected} />
            </div>
            <div className="kpi">
              <div className="kpi-label">Campaign-attributed revenue</div>
              <div className="kpi-value">{fmtMoneyCompact(data.kpis.attributedRevenue)}</div>
              <div className="kpi-sub">
                Attribution: {model} · {data.kpis.campaigns} campaigns · in range
              </div>
              <UnaffectedNote fields={data.unaffected} />
            </div>
          </div>
          <div className="chart-grid chart-grid-2">
            <Panel title="CTOR and unsubscribe rate per email" subtitle="Marketing emails published in range · lifetime stats" unaffected={data.unaffected}>
              {data.emails.length === 0 ? (
                <div className="placeholder small">No marketing emails were published in this range.</div>
              ) : (
                <div className="perf">
                  <div className="perf-head">
                    <span />
                    <span>CTOR</span>
                    <span>Unsubscribe rate</span>
                  </div>
                  <ul className="barlist">
                    {data.emails.map((e) => {
                      const selCamp = e.campaignId !== "" && isSelected(filters, "campaign", e.campaignId);
                      return (
                        <li key={e.id} className="perf-row static">
                          <span className="email-cell" title={`${e.name} · sent ${fmtInt(e.sent)}`}>
                            <span className="barlist-label">{e.name}</span>
                            {e.campaignId ? (
                              <button
                                className={`campaign-tag${selCamp ? " selected" : ""}`}
                                onClick={() => onFilter({ field: "campaign", value: e.campaignId, label: e.campaignName })}
                              >
                                {e.campaignName}
                              </button>
                            ) : (
                              <span className="muted">No campaign</span>
                            )}
                          </span>
                          <span className="perf-cell">
                            <span className="barlist-track">
                              <span className="bar c-blue" style={{ width: `${(e.ctor ?? 0) * 100}%` }} />
                            </span>
                            <span className="barlist-value">
                              {fmtPct(e.ctor)} <span className="barlist-extra">({fmtInt(e.clicks)}/{fmtInt(e.opens)})</span>
                            </span>
                          </span>
                          <span className="perf-cell">
                            <span className="barlist-track">
                              {/* scaled so 5% fills the bar: unsubscribe rates are small */}
                              <span className="bar c-red" style={{ width: `${Math.min(1, (e.unsubscribeRate ?? 0) / 0.05) * 100}%` }} />
                            </span>
                            <span className="barlist-value">
                              {pct2(e.unsubscribeRate)} <span className="barlist-extra">({fmtInt(e.unsubscribed)}/{fmtInt(e.delivered)})</span>
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Panel>
            <Panel title="Campaign-attributed revenue" subtitle={`Attribution: ${model} · in range`} unaffected={data.unaffected}>
              <BarList
                items={data.campaigns.map((c) => ({
                  value: c.id,
                  label: c.name,
                  count: c.revenue,
                  extra: `${fmtInt(c.deals)} deals`,
                }))}
                field="campaign"
                filters={filters}
                onFilter={onFilter}
                color="green"
                format={(n) => fmtMoney(n)}
                empty="No marketing campaigns in this account."
              />
            </Panel>
          </div>
        </>
      )}
    </section>
  );
}

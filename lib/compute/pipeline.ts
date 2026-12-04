// Pipeline-view KPIs and charts, computed server-side from the snapshot.
import type { HsDeal, Snapshot } from "@/lib/hubspot/model";
import type { Filter, FilterField } from "@/lib/filters";
import type { ActivityRow, BarItem, FunnelPipeline, IndustryPerformance, Kpi, PipelineResponse } from "@/lib/types";
import { applyFilters, companyValues, contactValues, dealValues, engagementValues } from "./entityFilters";
import { DAY_MS, getIndexes, isSent, type Indexes } from "./indexes";

type F = Pick<Filter, "field" | "value">[];

export function dealState(d: HsDeal, ix: Pick<Indexes, "stageById">) {
  const st = d.stageId ? ix.stageById.get(d.stageId) : undefined;
  const closed = !!st?.isClosed;
  const won = !!st?.isWon;
  // Close date = date the deal entered its current closed stage (stage history), else closedate.
  const closedAtIso = closed ? (d.enteredStage[d.stageId!] ?? d.closedate) : null;
  return {
    st,
    open: !!st && !closed,
    closed,
    won,
    lost: closed && !won,
    closedAt: closedAtIso ? Date.parse(closedAtIso) : NaN,
  };
}

function group<T>(items: T[], key: (t: T) => string[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items)
    for (const k of key(it)) {
      const a = m.get(k);
      if (a) a.push(it);
      else m.set(k, [it]);
    }
  return m;
}

const kpi = (value: number | null, unaffected: FilterField[], sub?: string): Kpi => ({ value, unaffected, sub });
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function computePipeline(s: Snapshot, fromMs: number, toMs: number, filters: F, now = Date.now()): PipelineResponse {
  const ix = getIndexes(s, now);
  const inRange = (t: number) => Number.isFinite(t) && t >= fromMs && t < toMs;
  const dv = dealValues(s, ix);
  const cv = contactValues(s, ix);
  const cov = companyValues(s, ix);

  // ---------- KPIs (all filters) ----------
  const deals = applyFilters(s.deals, dv, filters);
  const state = new Map(deals.items.map((d) => [d.id, dealState(d, ix)]));
  const open = deals.items.filter((d) => state.get(d.id)!.open);
  const closedInRange = deals.items.filter((d) => state.get(d.id)!.closed && inRange(state.get(d.id)!.closedAt));
  const wonInRange = closedInRange.filter((d) => state.get(d.id)!.won);
  const lostInRange = closedInRange.filter((d) => state.get(d.id)!.lost);

  const weighted = open.reduce((t, d) => t + (d.amount ?? 0) * (state.get(d.id)!.st?.probability ?? 0), 0);
  const openValue = open.reduce((t, d) => t + (d.amount ?? 0), 0);
  const wonRevenue = wonInRange.reduce((t, d) => t + (d.amount ?? 0), 0);
  const openCompanies = new Set(open.flatMap((d) => d.companyIds));
  const openNoCompany = open.filter((d) => d.companyIds.length === 0).length;
  const decided = wonInRange.length + lostInRange.length;

  const velocities = wonInRange
    .map((d) => (state.get(d.id)!.closedAt - Date.parse(d.createdate ?? "")) / DAY_MS)
    .filter((x) => Number.isFinite(x) && x >= 0);
  const wonNew = wonInRange.filter((d) => d.dealtype === "newbusiness" && d.amount !== null);
  const wonExisting = wonInRange.filter((d) => d.dealtype === "existingbusiness" && d.amount !== null);
  const untyped = wonInRange.filter((d) => !d.dealtype).length;
  const u = deals.unaffected;

  const kpis: PipelineResponse["kpis"] = {
    weightedPipeline: kpi(weighted, u, `${open.length} open deals · current`),
    openDealsValue: kpi(openValue, u, `${open.length} open deals · current`),
    closedWonRevenue: kpi(wonRevenue, u, `${wonInRange.length} deals won in range`),
    companiesInPipeline: kpi(
      openCompanies.size,
      u,
      openNoCompany ? `${openNoCompany} open deals have no company` : "distinct companies with open deals",
    ),
    winRate: kpi(decided ? wonInRange.length / decided : null, u, `${wonInRange.length} won / ${decided} closed in range`),
    salesVelocityDays: kpi(avg(velocities), u, `create → Closed Won · ${velocities.length} deals`),
    avgDealNew: kpi(avg(wonNew.map((d) => d.amount!)), u, `${wonNew.length} won in range`),
    avgDealExisting: kpi(
      avg(wonExisting.map((d) => d.amount!)),
      u,
      `${wonExisting.length} won in range${untyped ? ` · ${untyped} won without type` : ""}`,
    ),
  };

  // ---------- Funnel (excludes its own concept: deal stage) ----------
  // Cohort = deals created in the range. A deal "reached" a stage if it ever entered
  // that stage or any later one (stage history), so skipped stages still count.
  const fDeals = applyFilters(s.deals, dv, filters, "dealStage");
  const funnel: FunnelPipeline[] = s.pipelines.map((p) => {
    const order = p.stages.filter((st) => !(st.isClosed && !st.isWon)); // open stages + won
    const idx = new Map(order.map((st, i) => [st.id, i]));
    const cohort = fDeals.items.filter((d) => d.pipelineId === p.id && inRange(Date.parse(d.createdate ?? "")));
    const furthest = cohort.map((d) => {
      let m = -1;
      for (const id of [...Object.keys(d.enteredStage), d.stageId ?? ""]) {
        const i = idx.get(id);
        if (i !== undefined && i > m) m = i;
      }
      return m;
    });
    const reached = order.map((_, i) => furthest.filter((m) => m >= i).length);
    return {
      id: p.id,
      label: p.label,
      cohort: cohort.length,
      stages: order.map((st, i) => ({
        id: st.id,
        label: st.label,
        reached: reached[i],
        conversion: i === 0 ? null : reached[i - 1] ? reached[i] / reached[i - 1] : null,
      })),
    };
  });

  // ---------- Companies by Industry (current) ----------
  const cos = applyFilters(s.companies, cov, filters, "industry");
  const companiesByIndustry: BarItem[] = [...group(cos.items, (c) => [c.industry ?? ""])]
    .map(([v, a]) => ({ value: v, label: v ? (s.labels.industry[v] ?? v) : "No industry", count: a.length }))
    .sort((a, b) => b.count - a.count);

  // ---------- Contacts by Lead Status (dropdown order, then legacy, then empty) ----------
  const cLead = applyFilters(s.contacts, cv, filters, "leadStatus");
  const leadOrder = Object.keys(s.labels.leadStatus);
  const rank = (v: string) => (v ? leadOrder.indexOf(v) + 1 || 1e6 : 2e6);
  const contactsByLeadStatus: BarItem[] = [...group(cLead.items, (c) => [c.leadStatus ?? ""])]
    .map(([v, a]) => ({ value: v, label: v ? (s.labels.leadStatus[v] ?? v) : "No Lead Status", count: a.length }))
    .sort((a, b) => rank(a.value) - rank(b.value) || b.count - a.count);

  // ---------- Contacts by Owner ----------
  const cOwner = applyFilters(s.contacts, cv, filters, "owner");
  const contactsByOwner: BarItem[] = [...group(cOwner.items, (c) => [c.ownerId ?? ""])]
    .map(([v, a]) => ({ value: v, label: v ? (ix.ownerById.get(v)?.name ?? `Owner ${v}`) : "No owner", count: a.length }))
    .sort((a, b) => b.count - a.count);

  // ---------- Performance by Industry (deals closed in range, by company industry) ----------
  const pDeals = applyFilters(s.deals, dv, filters, "industry");
  const closedP = pDeals.items.filter((d) => {
    const st = dealState(d, ix);
    return st.closed && inRange(st.closedAt);
  });
  const industryPerformance: IndustryPerformance[] = [
    ...group(closedP, (d) => {
      const inds = d.companyIds.map((id) => ix.companyById.get(id)?.industry ?? "");
      return inds.length ? [...new Set(inds)] : [""];
    }),
  ]
    .map(([v, a]) => {
      const won = a.filter((d) => dealState(d, ix).won);
      return {
        value: v,
        label: v ? (s.labels.industry[v] ?? v) : "No company / industry",
        won: won.length,
        lost: a.length - won.length,
        winRate: a.length ? won.length / a.length : null,
        wonRevenue: won.reduce((t, d) => t + (d.amount ?? 0), 0),
      };
    })
    .sort((a, b) => b.wonRevenue - a.wonRevenue || b.won + b.lost - (a.won + a.lost));

  // ---------- Segment lists (members among the filtered contacts; HubSpot size as extra) ----------
  const cList = applyFilters(s.contacts, cv, filters, "list");
  const visible = new Set(cList.items.map((c) => c.id));
  const lists: BarItem[] = s.lists
    .map((l) => ({
      value: l.id,
      label: l.name,
      count: l.memberIds.filter((id) => visible.has(id)).length,
      extra: l.size !== null ? `${l.size.toLocaleString("en-US")} in list` : undefined,
    }))
    .sort((a, b) => b.count - a.count);

  // ---------- Activity per salesperson (Sales seat users; in range) ----------
  // Grouped by the engagement owner; excludes its own concept (owner) so other
  // salespeople fade instead of disappearing.
  const ev = engagementValues(s, ix);
  const fEmails = applyFilters(s.emails.filter((e) => isSent(e) && inRange(e.ts)), ev, filters, "owner");
  const fCalls = applyFilters(s.calls.filter((c) => inRange(c.ts)), ev, filters, "owner");
  const salesIds = s.salesOwnerIds ?? s.owners.filter((o) => !o.archived).map((o) => o.id);
  const act = new Map<string, ActivityRow>(
    salesIds.map((id) => [id, { ownerId: id, label: ix.ownerById.get(id)?.name ?? `Owner ${id}`, emailsSent: 0, connected: 0, unconnected: 0, unknown: 0 }]),
  );
  for (const e of fEmails.items) {
    const r = e.ownerId ? act.get(e.ownerId) : undefined;
    if (r) r.emailsSent++;
  }
  for (const c of fCalls.items) {
    const r = c.ownerId ? act.get(c.ownerId) : undefined;
    if (r) r[c.outcome]++;
  }
  const activity = [...act.values()].sort(
    (a, b) => b.emailsSent + b.connected + b.unconnected + b.unknown - (a.emailsSent + a.connected + a.unconnected + a.unknown) || a.label.localeCompare(b.label),
  );

  // ---------- Active vs Inactive accounts (last 90 days from today) ----------
  const acc = applyFilters(s.companies, cov, filters, "accountStatus");
  const active = acc.items.filter((c) => ix.activeCompanyIds.has(c.id)).length;

  return {
    fetchedAt: s.fetchedAt,
    rangeFromMs: fromMs,
    rangeToMs: toMs,
    kpis,
    funnel: { data: funnel, unaffected: fDeals.unaffected },
    companiesByIndustry: { data: companiesByIndustry, unaffected: cos.unaffected },
    contactsByLeadStatus: { data: contactsByLeadStatus, unaffected: cLead.unaffected },
    contactsByOwner: { data: contactsByOwner, unaffected: cOwner.unaffected },
    industryPerformance: { data: industryPerformance, unaffected: pDeals.unaffected },
    lists: { data: lists, unaffected: cList.unaffected },
    activity: {
      data: activity,
      unaffected: [...new Set([...fEmails.unaffected, ...fCalls.unaffected])],
      emailsAvailable: s.emailsAvailable,
      salesSeatsAvailable: s.salesOwnerIds !== null,
    },
    accounts: { data: { active, inactive: acc.items.length - active }, unaffected: acc.unaffected, emailsAvailable: s.emailsAvailable },
    warnings: s.warnings,
  };
}

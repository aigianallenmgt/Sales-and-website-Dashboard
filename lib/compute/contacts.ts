// Builds the Pipeline-view contacts table: one row per contact, only data
// belonging to that row. The contact set never depends on the date range;
// only activity counts/dates do.
import type { Snapshot, HsContact } from "@/lib/hubspot/model";
import type { ContactRow } from "@/lib/types";
import { groupFilters, type Filter, type FilterField } from "@/lib/filters";
import { DAY_MS, getIndexes, isReply, isSent, type Indexes } from "./indexes";

export const NO_PRIMARY_COMPANY = "No primary company recorded";

function label(map: Record<string, string>, v: string | null): string | null {
  if (!v) return null;
  return map[v] ?? v;
}

/** Value a contact has for a filter field ("" = empty). Arrays = any-of. */
export function contactFilterValues(c: HsContact, field: FilterField, s: Snapshot, ix: Indexes): string[] {
  const co = c.primaryCompanyId ? ix.companyById.get(c.primaryCompanyId) : undefined;
  switch (field) {
    case "company":
      return [co ? co.id : ""];
    case "industry":
      return [co?.industry ?? ""];
    case "leadStatus":
      return [c.leadStatus ?? ""];
    case "owner":
      return [c.ownerId ?? ""];
    case "lifecycle":
      return [c.lifecycle ?? ""];
    case "dealStage": {
      const deals = ix.openDealsByContact.get(c.id) ?? [];
      return deals.length ? deals.map((d) => d.stageId ?? "") : [""];
    }
    case "accountStatus":
      return [co ? (ix.activeCompanyIds.has(co.id) ? "Active" : "Inactive") : ""];
  }
}

export function filterContacts(s: Snapshot, filters: Pick<Filter, "field" | "value">[], ix = getIndexes(s)): HsContact[] {
  const groups = groupFilters(filters);
  if (groups.size === 0) return s.contacts;
  return s.contacts.filter((c) => {
    for (const [field, values] of groups) {
      if (!contactFilterValues(c, field, s, ix).some((v) => values.has(v))) return false;
    }
    return true;
  });
}

export function computeContactRows(
  s: Snapshot,
  fromMs: number,
  toMs: number,
  filters: Pick<Filter, "field" | "value">[],
  now = Date.now(),
): { rows: ContactRow[]; unavailableColumns: (keyof ContactRow)[] } {
  const ix = getIndexes(s, now);
  const inRange = (ts: number) => ts >= fromMs && ts < toMs;
  const opensReliable = s.emails.length > 0 && s.emails.some((e) => e.opened !== null);

  const rows = filterContacts(s, filters, ix).map((c): ContactRow => {
    const co = c.primaryCompanyId ? ix.companyById.get(c.primaryCompanyId) : undefined;
    const owner = c.ownerId ? ix.ownerById.get(c.ownerId) : undefined;

    let emailsSent = 0,
      emailsOpened = 0,
      emailsReplied = 0,
      connectedCalls = 0,
      unconnectedCalls = 0;
    let lastContacted = 0,
      lastReply = 0,
      lastActivity = 0;

    for (const e of ix.emailsByContact.get(c.id) ?? []) {
      if (!inRange(e.ts)) continue;
      lastActivity = Math.max(lastActivity, e.ts);
      if (isSent(e)) {
        emailsSent++;
        if (e.opened) emailsOpened++;
        lastContacted = Math.max(lastContacted, e.ts);
      } else if (isReply(e)) {
        emailsReplied++;
        lastReply = Math.max(lastReply, e.ts);
      }
    }
    for (const call of ix.callsByContact.get(c.id) ?? []) {
      if (!inRange(call.ts)) continue;
      lastActivity = Math.max(lastActivity, call.ts);
      lastContacted = Math.max(lastContacted, call.ts);
      if (call.outcome === "connected") connectedCalls++;
      else if (call.outcome === "unconnected") unconnectedCalls++;
    }

    const openDeals = ix.openDealsByContact.get(c.id) ?? [];
    // "Current deal stage": stage of the most recently created open deal.
    const latest = [...openDeals].sort((a, b) => (b.createdate ?? "").localeCompare(a.createdate ?? ""))[0];
    const stage = latest?.stageId ? ix.stageById.get(latest.stageId) : undefined;
    const multiPipeline = s.pipelines.length > 1;

    const name = [c.firstname, c.lastname].filter(Boolean).join(" ").trim() || c.email || `Contact ${c.id}`;

    return {
      id: c.id,
      name,
      email: c.email,
      companyId: co ? co.id : "",
      company: co ? co.name || `Company ${co.id}` : NO_PRIMARY_COMPANY,
      industry: co ? label(s.labels.industry, co.industry) : null,
      industryValue: co?.industry ?? null,
      leadStatus: label(s.labels.leadStatus, c.leadStatus),
      leadStatusValue: c.leadStatus,
      owner: owner ? owner.name : c.ownerId ? `Owner ${c.ownerId}` : null,
      ownerId: c.ownerId,
      lifecycle: label(s.labels.lifecycle, c.lifecycle),
      lifecycleValue: c.lifecycle,
      emailsSent,
      emailsOpened: opensReliable ? emailsOpened : null,
      emailsReplied,
      connectedCalls,
      unconnectedCalls,
      lastContacted: lastContacted ? new Date(lastContacted).toISOString() : null,
      lastReply: lastReply ? new Date(lastReply).toISOString() : null,
      daysSinceActivity: lastActivity ? Math.max(0, Math.floor((now - lastActivity) / DAY_MS)) : null,
      openDeals: openDeals.length,
      openDealsAmount: openDeals.reduce((sum, d) => sum + (d.amount ?? 0), 0),
      currentDealStage: stage ? (multiPipeline ? `${stage.pipelineLabel} · ${stage.label}` : stage.label) : null,
      currentDealStageId: stage ? stage.id : null,
      accountStatus: co ? (ix.activeCompanyIds.has(co.id) ? "Active" : "Inactive") : null,
      createdate: c.createdate,
    };
  });

  return { rows, unavailableColumns: opensReliable ? [] : ["emailsOpened"] };
}

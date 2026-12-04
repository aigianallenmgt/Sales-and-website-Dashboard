// How each filter field maps onto contacts, companies and deals.
// A value function returns the entity's values for a field ("" = empty/none),
// or `undefined` when that entity type cannot honour the field — the block then
// shows "Not affected by this filter" instead of misleading numbers.
import type { HsCompany, HsContact, HsDeal, Snapshot } from "@/lib/hubspot/model";
import { groupFilters, type Filter, type FilterField } from "@/lib/filters";
import type { Indexes } from "./indexes";

type Values = string[] | undefined;
export type ValueFn<T> = (item: T, field: FilterField) => Values;

const orEmpty = (a: (string | null | undefined)[]): string[] => {
  const v = [...new Set(a.map((x) => x ?? ""))];
  return v.length ? v : [""];
};

export function contactValues(_s: Snapshot, ix: Indexes): ValueFn<HsContact> {
  return (c, field) => {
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
      case "dealStage":
        return orEmpty((ix.openDealsByContact.get(c.id) ?? []).map((d) => d.stageId));
      case "dealType":
        return orEmpty((ix.dealsByContact.get(c.id) ?? []).map((d) => d.dealtype));
      case "list":
        return orEmpty(ix.listsByContact.get(c.id) ?? []);
      case "accountStatus":
        return [co ? (ix.activeCompanyIds.has(co.id) ? "Active" : "Inactive") : ""];
    }
  };
}

/** Companies: own fields directly; contact-only fields through contacts whose Primary company it is. */
export function companyValues(s: Snapshot, ix: Indexes): ValueFn<HsCompany> {
  const cv = contactValues(s, ix);
  return (co, field) => {
    switch (field) {
      case "company":
        return [co.id];
      case "industry":
        return [co.industry ?? ""];
      case "owner":
        return [co.ownerId ?? ""];
      case "accountStatus":
        return [ix.activeCompanyIds.has(co.id) ? "Active" : "Inactive"];
      case "dealStage":
        return orEmpty((ix.dealsByCompany.get(co.id) ?? []).filter((d) => !ix.stageById.get(d.stageId ?? "")?.isClosed).map((d) => d.stageId));
      case "dealType":
        return orEmpty((ix.dealsByCompany.get(co.id) ?? []).map((d) => d.dealtype));
      case "leadStatus":
      case "lifecycle":
      case "list":
        return orEmpty((ix.contactsByPrimaryCompany.get(co.id) ?? []).flatMap((c) => cv(c, field) ?? []));
    }
  };
}

/** Deals: deal fields directly, company fields through associated companies; contact-only fields not honoured. */
export function dealValues(_s: Snapshot, ix: Indexes): ValueFn<HsDeal> {
  return (d, field) => {
    const cos = d.companyIds.map((id) => ix.companyById.get(id)).filter((x): x is HsCompany => !!x);
    switch (field) {
      case "dealStage":
        return [d.stageId ?? ""];
      case "dealType":
        return [d.dealtype ?? ""];
      case "owner":
        return [d.ownerId ?? ""];
      case "company":
        return orEmpty(cos.map((c) => c.id));
      case "industry":
        return orEmpty(cos.map((c) => c.industry));
      case "accountStatus":
        return orEmpty(cos.map((c) => (ix.activeCompanyIds.has(c.id) ? "Active" : "Inactive")));
      case "leadStatus":
      case "lifecycle":
      case "list":
        return undefined;
    }
  };
}

/** Logged emails/calls: owner = engagement owner; other fields through associated contacts. */
export function engagementValues(s: Snapshot, ix: Indexes): ValueFn<{ ownerId: string | null; contactIds: string[] }> {
  const cv = contactValues(s, ix);
  return (e, field) => {
    if (field === "owner") return [e.ownerId ?? ""];
    const contacts = e.contactIds.map((id) => ix.contactById.get(id)).filter((c): c is HsContact => !!c);
    return orEmpty(contacts.flatMap((c) => cv(c, field) ?? []));
  };
}

export interface Filtered<T> {
  items: T[];
  /** Filter fields present but not honoured by this entity type. */
  unaffected: FilterField[];
}

/**
 * Applies filters (OR within a field, AND across fields).
 * `exclude` skips a field — used by a chart of that concept so its other values
 * stay visible (faded) instead of disappearing.
 */
export function applyFilters<T>(
  items: T[],
  fn: ValueFn<T>,
  filters: Pick<Filter, "field" | "value">[],
  exclude?: FilterField,
): Filtered<T> {
  const groups = groupFilters(filters.filter((f) => f.field !== exclude));
  if (groups.size === 0 || items.length === 0) return { items, unaffected: [] };
  const unaffected = [...groups.keys()].filter((f) => fn(items[0], f) === undefined);
  const active = [...groups].filter(([f]) => !unaffected.includes(f));
  return {
    items: items.filter((it) => active.every(([f, vals]) => (fn(it, f) ?? []).some((v) => vals.has(v)))),
    unaffected,
  };
}

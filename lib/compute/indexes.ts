// Per-snapshot lookup tables, built once and memoised.
import type { HsCall, HsCompany, HsContact, HsDeal, HsEmail, HsOwner, HsStage, Snapshot } from "@/lib/hubspot/model";

export const DAY_MS = 86_400_000;
export const ACTIVE_WINDOW_DAYS = 90;

export interface Indexes {
  contactById: Map<string, HsContact>;
  companyById: Map<string, HsCompany>;
  ownerById: Map<string, HsOwner>;
  stageById: Map<string, HsStage & { pipelineId: string; pipelineLabel: string }>;
  emailsByContact: Map<string, HsEmail[]>;
  callsByContact: Map<string, HsCall[]>;
  openDealsByContact: Map<string, HsDeal[]>;
  dealsByContact: Map<string, HsDeal[]>;
  dealsByCompany: Map<string, HsDeal[]>;
  /** Contacts whose Primary company is the key. */
  contactsByPrimaryCompany: Map<string, HsContact[]>;
  listsByContact: Map<string, string[]>;
  /** Companies that are "Active" (last 90 days from today). */
  activeCompanyIds: Set<string>;
  activeComputedAt: number;
}

const cache = new WeakMap<Snapshot, Indexes>();

function push<T>(m: Map<string, T[]>, k: string, v: T) {
  const a = m.get(k);
  if (a) a.push(v);
  else m.set(k, [v]);
}

export function isOpenDeal(d: HsDeal, ix: Pick<Indexes, "stageById">): boolean {
  if (!d.stageId) return false;
  const st = ix.stageById.get(d.stageId);
  return st ? !st.isClosed : false;
}

/** Inbound reply = logged incoming email. */
export function isReply(e: HsEmail) {
  return e.direction === "INCOMING_EMAIL";
}
/** Email sent by the team to the contact (forwarded emails are not counted as sent). */
export function isSent(e: HsEmail) {
  return e.direction === "EMAIL";
}

export function getIndexes(s: Snapshot, now = Date.now()): Indexes {
  const hit = cache.get(s);
  // Active accounts depend on "today": recompute if the cached day changed.
  if (hit && Math.floor(hit.activeComputedAt / DAY_MS) === Math.floor(now / DAY_MS)) return hit;

  const contactById = new Map(s.contacts.map((c) => [c.id, c]));
  const companyById = new Map(s.companies.map((c) => [c.id, c]));
  const ownerById = new Map(s.owners.map((o) => [o.id, o]));
  const stageById: Indexes["stageById"] = new Map();
  for (const p of s.pipelines)
    for (const st of p.stages) stageById.set(st.id, { ...st, pipelineId: p.id, pipelineLabel: p.label });

  const emailsByContact = new Map<string, HsEmail[]>();
  for (const e of s.emails) for (const cid of e.contactIds) push(emailsByContact, cid, e);
  const callsByContact = new Map<string, HsCall[]>();
  for (const c of s.calls) for (const cid of c.contactIds) push(callsByContact, cid, c);

  const openDealsByContact = new Map<string, HsDeal[]>();
  const dealsByContact = new Map<string, HsDeal[]>();
  const dealsByCompany = new Map<string, HsDeal[]>();
  for (const d of s.deals) {
    for (const cid of d.contactIds) push(dealsByContact, cid, d);
    for (const coid of d.companyIds) push(dealsByCompany, coid, d);
    if (!isOpenDeal(d, { stageById })) continue;
    for (const cid of d.contactIds) push(openDealsByContact, cid, d);
  }
  const contactsByPrimaryCompany = new Map<string, HsContact[]>();
  for (const c of s.contacts) if (c.primaryCompanyId) push(contactsByPrimaryCompany, c.primaryCompanyId, c);
  const listsByContact = new Map<string, string[]>();
  for (const l of s.lists ?? []) for (const id of l.memberIds) push(listsByContact, id, l.id);

  // Active account: >=1 associated contact who in the last 90 days (from today)
  // replied to an email or took part in a connected call.
  const since = now - ACTIVE_WINDOW_DAYS * DAY_MS;
  const engagedContacts = new Set<string>();
  for (const e of s.emails) if (isReply(e) && e.ts >= since && e.ts <= now) e.contactIds.forEach((id) => engagedContacts.add(id));
  for (const c of s.calls)
    if (c.outcome === "connected" && c.ts >= since && c.ts <= now) c.contactIds.forEach((id) => engagedContacts.add(id));
  const activeCompanyIds = new Set<string>();
  for (const id of engagedContacts) {
    const c = contactById.get(id);
    if (!c) continue;
    for (const co of c.companyIds) if (companyById.has(co)) activeCompanyIds.add(co);
  }

  const ix: Indexes = {
    contactById,
    companyById,
    ownerById,
    stageById,
    emailsByContact,
    callsByContact,
    openDealsByContact,
    dealsByContact,
    dealsByCompany,
    contactsByPrimaryCompany,
    listsByContact,
    activeCompanyIds,
    activeComputedAt: now,
  };
  cache.set(s, ix);
  return ix;
}

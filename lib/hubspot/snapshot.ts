// Downloads one HubSpot account into a compact Snapshot.
// Read-only: GET list endpoints + POST batch/read for associations.
import { hubspotToken, type CompanyKey } from "@/lib/companies";
import { HubSpotClient, HubSpotError } from "./client";
import type { CallOutcome, HsCall, HsCompany, HsContact, HsDeal, HsEmail, HsList, HsOwner, HsPipeline, Snapshot } from "./model";

type Props = Record<string, string | null>;
interface AssocRef {
  id: string;
  type: string;
}
interface CrmObject {
  id: string;
  properties: Props;
  propertiesWithHistory?: Record<string, { value: string | null; timestamp: string }[]>;
  associations?: Record<string, { results: AssocRef[]; paging?: unknown }>;
}
interface ListPage {
  results: CrmObject[];
  paging?: { next?: { after: string } };
}

/** HubSpot-defined association type id for contact→company "Primary" (279 = unlabeled). */
export const PRIMARY_CONTACT_TO_COMPANY_TYPE_ID = 1;

/** Default call outcome GUIDs from HubSpot's calls API guide. */
export const DEFAULT_CALL_OUTCOMES: Record<string, string> = {
  "9d9162e7-6cf3-4944-bf63-4dff82258764": "Busy",
  "f240bbac-87c9-4f6e-bf70-924b57d47db7": "Connected",
  "a4c4c377-d246-4b32-a13b-75a56a4cd0ff": "Left live message",
  "b2cf5968-551e-4856-9783-52b3da59a7d0": "Left voicemail",
  "73a0d17f-1163-4015-bdd5-ec830791da20": "No answer",
  "17b47fee-58de-441e-a44c-c6300d46f273": "Wrong number",
};

export async function listAll(
  hs: HubSpotClient,
  objectType: string,
  properties: string[],
  associations: string[] = [],
  opts: { propertiesWithHistory?: string[] } = {},
): Promise<CrmObject[]> {
  const out: CrmObject[] = [];
  let after: string | undefined;
  // Requesting history lowers HubSpot's per-page maximum (number not documented): use 50.
  const limit = opts.propertiesWithHistory?.length ? "50" : "100";
  do {
    const q = new URLSearchParams({ limit, archived: "false" });
    if (properties.length) q.set("properties", properties.join(","));
    if (opts.propertiesWithHistory?.length) q.set("propertiesWithHistory", opts.propertiesWithHistory.join(","));
    if (associations.length) q.set("associations", associations.join(","));
    if (after) q.set("after", after);
    const page = await hs.request<ListPage>(`/crm/v3/objects/${objectType}?${q}`);
    out.push(...page.results);
    after = page.paging?.next?.after;
  } while (after);
  return out;
}

function assocIds(o: CrmObject, key: string): string[] {
  const r = o.associations?.[key]?.results ?? [];
  return [...new Set(r.map((a) => String(a.id)))];
}

function ms(v: string | null | undefined): number {
  if (!v) return 0;
  const n = /^\d+$/.test(v) ? Number(v) : Date.parse(v);
  return Number.isFinite(n) ? n : 0;
}

function num(v: string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function optional<T>(warnings: string[], what: string, fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HubSpotError && (e.status === 403 || e.status === 401 || e.status === 404)) {
      warnings.push(`${what}: ${e.message}`);
      return fallback;
    }
    throw e;
  }
}

/** Classify a call outcome label. Unclear/empty → "unknown" (never unconnected). */
export function classifyOutcome(label: string | null | undefined): CallOutcome {
  if (!label) return "unknown";
  const l = label.toLowerCase().trim();
  if (/(not connected|unconnected|no answer|busy|voicemail|wrong number|bad number|disconnected|no connect)/.test(l))
    return "unconnected";
  if (/^connected$|\bconnected\b/.test(l)) return "connected";
  return "unknown";
}

async function propertyLabels(hs: HubSpotClient, objectType: string, name: string): Promise<Record<string, string>> {
  const p = await hs.request<{ options?: { label: string; value: string }[] }>(
    `/crm/v3/properties/${objectType}/${encodeURIComponent(name)}`,
  );
  return Object.fromEntries((p.options ?? []).map((o) => [o.value, o.label]));
}

/**
 * HubSpot's original default Lead Status options. Records can still hold these
 * values after the dropdown was customised; they then have no current label.
 */
export const LEGACY_LEAD_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  OPEN_DEAL: "Open Deal",
  UNQUALIFIED: "Unqualified",
  ATTEMPTED_TO_CONTACT: "Attempted to Contact",
  CONNECTED: "Connected",
  BAD_TIMING: "Bad Timing",
};

const normKey = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Maps a stored enum value to the dropdown option it corresponds to, ignoring
 * case/spaces/punctuation ("Qualified" → "QUALIFIED"). Unknown values pass through.
 */
export function enumNormalizer(labels: Record<string, string>): (v: string | null | undefined) => string | null {
  const byKey = new Map<string, string>();
  for (const value of Object.keys(labels)) byKey.set(normKey(value), value);
  for (const [value, label] of Object.entries(labels)) if (!byKey.has(normKey(label))) byKey.set(normKey(label), value);
  return (v) => {
    if (!v) return null;
    if (v in labels) return v;
    return byKey.get(normKey(v)) ?? v;
  };
}

async function fetchOwners(hs: HubSpotClient): Promise<HsOwner[]> {
  const out: HsOwner[] = [];
  for (const archived of [false, true]) {
    let after: string | undefined;
    do {
      const q = new URLSearchParams({ limit: "100", archived: String(archived) });
      if (after) q.set("after", after);
      const page = await hs.request<{
        results: { id: string; userId?: number; email?: string; firstName?: string; lastName?: string }[];
        paging?: { next?: { after: string } };
      }>(`/crm/v3/owners?${q}`);
      for (const o of page.results) {
        const name = [o.firstName, o.lastName].filter(Boolean).join(" ").trim() || o.email || `Owner ${o.id}`;
        out.push({ id: String(o.id), userId: o.userId ? String(o.userId) : null, name, email: o.email ?? null, archived });
      }
      after = page.paging?.next?.after;
    } while (after);
  }
  return out;
}

async function fetchPipelines(hs: HubSpotClient): Promise<HsPipeline[]> {
  const r = await hs.request<{
    results: {
      id: string;
      label: string;
      archived?: boolean;
      stages: { id: string; label: string; displayOrder: number; archived?: boolean; metadata?: Record<string, string> }[];
    }[];
  }>(`/crm/v3/pipelines/deals`);
  return r.results
    .filter((p) => !p.archived)
    .map((p) => ({
      id: p.id,
      label: p.label,
      stages: p.stages
        .filter((s) => !s.archived)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((s) => {
          const probability = num(s.metadata?.probability);
          const isClosed = s.metadata?.isClosed === "true";
          return {
            id: s.id,
            label: s.label,
            displayOrder: s.displayOrder,
            probability,
            isClosed,
            isWon: isClosed && probability === 1,
          };
        }),
    }));
}

/** Contact→company associations with labels (v4). Returns contactId → { primary, all }. */
async function fetchContactCompanyAssociations(
  hs: HubSpotClient,
  contactIds: string[],
): Promise<Map<string, { primary: string | null; all: string[] }>> {
  const out = new Map<string, { primary: string | null; all: string[] }>();
  const BATCH = 1000; // documented max inputs per request
  type Input = { id: string; after?: string };
  let pending: Input[] = contactIds.map((id) => ({ id }));
  // Each input pages independently: re-send inputs whose result has paging.next.after.
  while (pending.length) {
    const chunks: Input[][] = [];
    for (let i = 0; i < pending.length; i += BATCH) chunks.push(pending.slice(i, i + BATCH));
    const next: Input[] = [];
    await Promise.all(
      chunks.map(async (chunk) => {
        const r = await hs.request<{
          results: {
            from: { id: string };
            to: { toObjectId: number | string; associationTypes: { category: string; typeId: number; label: string | null }[] }[];
            paging?: { next?: { after: string } };
          }[];
        }>(`/crm/v4/associations/contacts/companies/batch/read`, {
          method: "POST",
          body: { inputs: chunk },
        });
        for (const row of r.results) {
          const key = String(row.from.id);
          const entry = out.get(key) ?? { primary: null, all: [] };
          for (const t of row.to) {
            const id = String(t.toObjectId);
            if (!entry.all.includes(id)) entry.all.push(id);
            if (
              t.associationTypes.some(
                (a) => a.category === "HUBSPOT_DEFINED" && a.typeId === PRIMARY_CONTACT_TO_COMPANY_TYPE_ID,
              )
            )
              entry.primary = id;
          }
          out.set(key, entry);
          if (row.paging?.next?.after) next.push({ id: key, after: row.paging.next.after });
        }
      }),
    );
    pending = next;
  }
  return out;
}

/** Contact lists (objectTypeId 0-1) with sizes and member contact ids. Scope: crm.lists.read. */
async function fetchContactLists(hs: HubSpotClient): Promise<HsList[]> {
  type L = { listId: string; name: string; processingType: string; objectTypeId: string; additionalProperties?: Record<string, string> };
  const lists: L[] = [];
  let offset = 0;
  for (;;) {
    const r = await hs.request<{ lists: L[]; hasMore: boolean; offset: number }>(`/crm/v3/lists/search`, {
      method: "POST",
      body: { offset, count: 500, additionalProperties: ["hs_list_size"] },
    });
    lists.push(...r.lists);
    if (!r.hasMore || r.lists.length === 0) break;
    offset = r.offset;
  }
  const contactLists = lists.filter((l) => l.objectTypeId === "0-1");
  return Promise.all(
    contactLists.map(async (l) => {
      const memberIds: string[] = [];
      let after: string | undefined;
      do {
        const q = new URLSearchParams({ limit: "250" });
        if (after) q.set("after", after);
        const page = await hs.request<{ results: { recordId: string }[]; paging?: { next?: { after: string } } }>(
          `/crm/v3/lists/${l.listId}/memberships?${q}`,
        );
        for (const m of page.results) memberIds.push(String(m.recordId));
        after = page.paging?.next?.after;
      } while (after);
      return {
        id: String(l.listId),
        name: l.name,
        size: num(l.additionalProperties?.hs_list_size),
        processingType: l.processingType,
        memberIds,
      };
    }),
  );
}

/**
 * User ids holding a Sales seat. seatNames is only returned by the date-versioned
 * Users API (/settings/users/2026-09), not by /settings/v3/users. Scope: settings.users.read.
 * Observed values: "sales-enterprise", "core", "partner", "view-only" → Sales = "sales-*".
 */
async function fetchSalesUserIds(hs: HubSpotClient): Promise<string[]> {
  const ids: string[] = [];
  let after: string | undefined;
  do {
    const q = new URLSearchParams({ limit: "100" });
    if (after) q.set("after", after);
    const page = await hs.request<{ results: { id: string; seatNames?: string[] }[]; paging?: { next?: { after: string } } }>(
      `/settings/users/2026-09?${q}`,
    );
    for (const u of page.results) if ((u.seatNames ?? []).some((n) => /^sales/i.test(n))) ids.push(String(u.id));
    after = page.paging?.next?.after;
  } while (after);
  return ids;
}

export async function buildSnapshot(company: CompanyKey): Promise<Snapshot> {
  const started = Date.now();
  const hs = new HubSpotClient(hubspotToken(company));
  const warnings: string[] = [];

  // Metadata first (small, needed to know which date-entered properties to request).
  const [owners, pipelines, leadStatus, industry, lifecycle, dealtype, dispositions, salesUserIds] = await Promise.all([
    optional(warnings, "Owners", [] as HsOwner[], () => fetchOwners(hs)),
    fetchPipelines(hs),
    optional(warnings, "Lead Status labels", {}, () => propertyLabels(hs, "contacts", "hs_lead_status")),
    optional(warnings, "Industry labels", {}, () => propertyLabels(hs, "companies", "industry")),
    optional(warnings, "Lifecycle labels", {}, () => propertyLabels(hs, "contacts", "lifecyclestage")),
    optional(warnings, "Deal type labels", {}, () => propertyLabels(hs, "deals", "dealtype")),
    optional(warnings, "Call outcomes", [] as { id: string; label: string }[], () =>
      hs.request<{ id: string; label: string }[]>(`/calling/v1/dispositions`),
    ),
    optional(warnings, "Sales seats (Users API)", null as string[] | null, () => fetchSalesUserIds(hs)),
  ]);
  // Default outcome GUIDs (HubSpot calls guide) as fallback; account values override.
  const dispositionLabel = new Map<string, string>(Object.entries(DEFAULT_CALL_OUTCOMES));
  for (const d of dispositions) dispositionLabel.set(d.id, d.label);
  const stageIds = pipelines.flatMap((p) => p.stages.map((s) => s.id));
  const dateEnteredProps = stageIds.map((id) => `hs_v2_date_entered_${id}`);

  const warningsBeforeEmails = warnings.length;
  const [rawContacts, rawCompanies, rawDeals, rawEmails, rawCalls, lists] = await Promise.all([
    listAll(hs, "contacts", ["firstname", "lastname", "email", "hubspot_owner_id", "hs_lead_status", "lifecyclestage", "createdate"]),
    listAll(hs, "companies", ["name", "industry", "hubspot_owner_id"]),
    listAll(
      hs,
      "deals",
      ["dealname", "amount", "pipeline", "dealstage", "dealtype", "createdate", "closedate", "hubspot_owner_id", ...dateEnteredProps],
      ["contacts", "companies"],
      { propertiesWithHistory: ["dealstage"] },
    ),
    optional(warnings, "Logged emails", [] as CrmObject[], () =>
      listAll(hs, "emails", ["hs_timestamp", "hs_email_direction", "hubspot_owner_id"], ["contacts"]),
    ),
    optional(warnings, "Logged calls", [] as CrmObject[], () =>
      listAll(hs, "calls", ["hs_timestamp", "hs_call_direction", "hs_call_disposition", "hubspot_owner_id"], ["contacts"]),
    ),
    optional(warnings, "Contact lists", [] as HsList[], () => fetchContactLists(hs)),
  ]);

  // Canonicalise enum values to dropdown options; keep labels for legacy Lead Status values.
  const normLead = enumNormalizer(leadStatus);
  const normIndustry = enumNormalizer(industry);
  const normLifecycle = enumNormalizer(lifecycle);
  const normDealtype = enumNormalizer(dealtype);
  const leadStatusLabels: Record<string, string> = { ...leadStatus };
  for (const c of rawContacts) {
    const v = normLead(c.properties.hs_lead_status);
    if (v && !(v in leadStatusLabels) && LEGACY_LEAD_STATUS_LABELS[v]) leadStatusLabels[v] = LEGACY_LEAD_STATUS_LABELS[v];
  }

  const assoc = await fetchContactCompanyAssociations(
    hs,
    rawContacts.map((c) => c.id),
  );

  const contacts: HsContact[] = rawContacts.map((c) => {
    const a = assoc.get(c.id);
    return {
      id: c.id,
      firstname: c.properties.firstname ?? null,
      lastname: c.properties.lastname ?? null,
      email: c.properties.email ?? null,
      ownerId: c.properties.hubspot_owner_id || null,
      leadStatus: normLead(c.properties.hs_lead_status),
      lifecycle: normLifecycle(c.properties.lifecyclestage),
      createdate: c.properties.createdate ?? null,
      primaryCompanyId: a?.primary ?? null,
      companyIds: a?.all ?? [],
    };
  });

  const companies: HsCompany[] = rawCompanies.map((c) => ({
    id: c.id,
    name: c.properties.name ?? null,
    industry: normIndustry(c.properties.industry),
    ownerId: c.properties.hubspot_owner_id || null,
  }));

  const deals: HsDeal[] = rawDeals.map((d) => {
    // Stage entry dates from the dealstage history (earliest time the deal had each stage);
    // fall back to the hs_v2_date_entered_* calculated properties where history has no entry.
    const enteredStage: Record<string, string> = {};
    for (const h of d.propertiesWithHistory?.dealstage ?? []) {
      if (!h.value || !h.timestamp) continue;
      const prev = enteredStage[h.value];
      if (!prev || Date.parse(h.timestamp) < Date.parse(prev)) enteredStage[h.value] = h.timestamp;
    }
    for (const id of stageIds) {
      const v = d.properties[`hs_v2_date_entered_${id}`];
      if (v && !enteredStage[id]) enteredStage[id] = v;
    }
    return {
      id: d.id,
      name: d.properties.dealname ?? null,
      amount: num(d.properties.amount),
      pipelineId: d.properties.pipeline || null,
      stageId: d.properties.dealstage || null,
      dealtype: normDealtype(d.properties.dealtype),
      createdate: d.properties.createdate ?? null,
      closedate: d.properties.closedate ?? null,
      ownerId: d.properties.hubspot_owner_id || null,
      contactIds: assocIds(d, "contacts"),
      companyIds: assocIds(d, "companies"),
      enteredStage,
    };
  });

  const emails: HsEmail[] = rawEmails.map((e) => ({
    id: e.id,
    ts: ms(e.properties.hs_timestamp),
    direction: e.properties.hs_email_direction || null,
    ownerId: e.properties.hubspot_owner_id || null,
    contactIds: assocIds(e, "contacts"),
    opened: null, // per-email open data for one-to-one sales emails is not exposed reliably
  }));

  const calls: HsCall[] = rawCalls.map((c) => {
    const disp = c.properties.hs_call_disposition || null;
    const label = disp ? (dispositionLabel.get(disp) ?? null) : null;
    return {
      id: c.id,
      ts: ms(c.properties.hs_timestamp),
      direction: c.properties.hs_call_direction || null,
      outcome: classifyOutcome(label),
      dispositionLabel: label,
      ownerId: c.properties.hubspot_owner_id || null,
      contactIds: assocIds(c, "contacts"),
    };
  });

  return {
    company,
    fetchedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    requestCount: hs.requestCount,
    owners,
    pipelines,
    labels: { leadStatus: leadStatusLabels, industry, lifecycle, dealtype },
    contacts,
    companies,
    deals,
    emails,
    calls,
    lists,
    salesOwnerIds: salesUserIds ? owners.filter((o) => o.userId && salesUserIds.includes(o.userId)).map((o) => o.id) : null,
    emailsAvailable: !warnings.slice(warningsBeforeEmails).some((w) => w.startsWith("Logged emails")),
    warnings,
  };
}

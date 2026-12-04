// Phase 5 — marketing email metrics (read-only).
// Endpoints (HubSpot docs, verified against both accounts on 2026-12-04):
//   GET /marketing/v3/emails?includeStats=true            → per-email stats.counters / stats.ratios
//     counters.open / counters.click are recipient (unique) counts: HubSpot's own
//     ratios.openratio = open ÷ delivered and ratios.clickthroughratio = click ÷ open,
//     defined in HubSpot's help as "recipients who opened/clicked". Stats are lifetime.
//   GET /marketing/v3/campaigns                           → campaign names (hs_name)
//   GET /marketing/v3/campaigns/{id}/reports/revenue      → attributed revenue for a model + date range
import { hubspotToken, type CompanyKey } from "@/lib/companies";
import { groupFilters, type Filter } from "@/lib/filters";
import { toISODate } from "@/lib/range";
import { HubSpotClient } from "./client";
import {
  ATTRIBUTION_MODEL,
  type MarketingEmailRow,
  type MarketingResponse,
  type CampaignRevenueRow,
} from "./marketingShared";

export * from "./marketingShared";

interface RawEmail {
  id: string;
  name?: string;
  subject?: string;
  type?: string;
  state?: string;
  publishDate?: string;
  publishedAt?: string;
  campaign?: string;
  campaignName?: string;
  stats?: { counters?: Record<string, number> };
}

/** Service emails (ticket notifications) are not marketing emails. */
const EXCLUDED_TYPES = new Set(["TICKET_EMAIL"]);
const DAY = 86_400_000;

const g = globalThis as unknown as {
  __mktCache?: Map<string, { exp: number; value: unknown }>;
};
const cache = (g.__mktCache ??= new Map());
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value as T;
  const value = await fn();
  cache.set(key, { exp: Date.now() + ttl, value });
  return value;
}
const TTL = 15 * 60 * 1000;

async function listEmails(hs: HubSpotClient): Promise<RawEmail[]> {
  const out: RawEmail[] = [];
  let after: string | undefined;
  do {
    const q = new URLSearchParams({ limit: "100", includeStats: "true", archived: "false" });
    if (after) q.set("after", after);
    const page = await hs.request<{ results: RawEmail[]; paging?: { next?: { after: string } } }>(`/marketing/v3/emails?${q}`);
    out.push(...page.results);
    after = page.paging?.next?.after;
  } while (after);
  return out;
}

async function listCampaigns(hs: HubSpotClient): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  let after: string | undefined;
  do {
    const q = new URLSearchParams({ limit: "100", properties: "hs_name" });
    if (after) q.set("after", after);
    const page = await hs.request<{ results: { id: string; properties?: { hs_name?: string } }[]; paging?: { next?: { after: string } } }>(
      `/marketing/v3/campaigns?${q}`,
    );
    for (const c of page.results) out.push({ id: c.id, name: c.properties?.hs_name || `Campaign ${c.id}` });
    after = page.paging?.next?.after;
  } while (after);
  return out;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export async function marketingReport(
  company: CompanyKey,
  fromMs: number,
  toMs: number,
  filters: Pick<Filter, "field" | "value">[],
): Promise<MarketingResponse> {
  const hs = new HubSpotClient(hubspotToken(company));
  const [emails, campaigns] = await cached(`mkt:${company}`, TTL, () => Promise.all([listEmails(hs), listCampaigns(hs)]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const startDate = toISODate(new Date(fromMs));
  const endDate = toISODate(new Date(toMs - DAY));

  // Attributed revenue per campaign for the date range (one call per campaign).
  const revenue: CampaignRevenueRow[] = await cached(`rev:${company}:${startDate}:${endDate}`, TTL, () =>
    Promise.all(
      campaigns.map(async (c) => {
        const q = new URLSearchParams({ attributionModel: ATTRIBUTION_MODEL, startDate, endDate });
        const r = await hs.request<{ currencyCode?: string; revenueAmount?: number; dealsNumber?: number; contactsNumber?: number }>(
          `/marketing/v3/campaigns/${c.id}/reports/revenue?${q}`,
        );
        return {
          id: c.id,
          name: c.name,
          revenue: Number(r.revenueAmount ?? 0),
          deals: Number(r.dealsNumber ?? 0),
          contacts: Number(r.contactsNumber ?? 0),
          currency: r.currencyCode ?? "USD",
        };
      }),
    ),
  );

  // Sent marketing emails published in the range.
  const sel = groupFilters(filters).get("campaign");
  const rows: MarketingEmailRow[] = emails
    .filter((e) => !EXCLUDED_TYPES.has(e.type ?? "") && (e.stats?.counters?.sent ?? 0) > 0)
    .filter((e) => {
      const t = Date.parse(e.publishedAt ?? e.publishDate ?? "");
      return Number.isFinite(t) && t >= fromMs && t < toMs;
    })
    .map((e) => {
      const c = e.stats?.counters ?? {};
      const open = c.open ?? 0;
      const click = c.click ?? 0;
      const delivered = c.delivered ?? 0;
      const unsubscribed = c.unsubscribed ?? 0;
      return {
        id: e.id,
        name: e.name || e.subject || `Email ${e.id}`,
        publishDate: e.publishedAt ?? e.publishDate ?? null,
        campaignId: e.campaign ?? "",
        campaignName: e.campaign ? (campaignName.get(e.campaign) ?? e.campaignName ?? e.campaign) : "No campaign",
        sent: c.sent ?? 0,
        delivered,
        opens: open,
        clicks: click,
        unsubscribed,
        ctor: ratio(click, open),
        unsubscribeRate: ratio(unsubscribed, delivered),
      };
    })
    .sort((a, b) => (b.publishDate ?? "").localeCompare(a.publishDate ?? ""));

  const filteredEmails = sel ? rows.filter((r) => sel.has(r.campaignId)) : rows;
  const filteredRevenue = sel ? revenue.filter((r) => sel.has(r.id)) : revenue;
  const sum = (a: MarketingEmailRow[], k: keyof MarketingEmailRow) => a.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const unaffected = [...groupFilters(filters).keys()].filter((f) => f !== "campaign");

  return {
    attributionModel: ATTRIBUTION_MODEL,
    kpis: {
      ctor: ratio(sum(filteredEmails, "clicks"), sum(filteredEmails, "opens")),
      unsubscribeRate: ratio(sum(filteredEmails, "unsubscribed"), sum(filteredEmails, "delivered")),
      attributedRevenue: filteredRevenue.reduce((t, r) => t + r.revenue, 0),
      emailsSent: filteredEmails.length,
      campaigns: filteredRevenue.length,
    },
    emails: filteredEmails,
    // The revenue chart is the campaign concept: keep all campaigns (selected one highlighted).
    campaigns: revenue.sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name)),
    unaffected,
  };
}

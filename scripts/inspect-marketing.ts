// Dev helper: prints the stats keys of sent marketing emails (no secrets).
//   npx tsx scripts/inspect-marketing.ts
import fs from "node:fs";
import { hubspotToken } from "../lib/companies";
import { HubSpotClient } from "../lib/hubspot/client";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

(async () => {
  const hs = new HubSpotClient(hubspotToken("gvl"));
  const r = await hs.request<{ results: Record<string, any>[] }>("/marketing/v3/emails?limit=100&includeStats=true");
  for (const e of r.results.filter((x) => (x.stats?.counters?.sent ?? 0) > 0)) {
    console.log(e.name, { type: e.type, state: e.state, publishDate: e.publishDate, publishedAt: e.publishedAt, campaign: e.campaign });
    console.log("  counters:", JSON.stringify(e.stats.counters));
    console.log("  ratios:", JSON.stringify(e.stats.ratios));
  }
})().catch((e) => { console.error(String(e)); process.exit(1); });

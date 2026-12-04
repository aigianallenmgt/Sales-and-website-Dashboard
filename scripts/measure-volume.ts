// Measures record volume per object in each HubSpot account, and (with --full)
// times a complete snapshot download to decide the caching strategy.
//
//   npm run measure            -> counts only (fast, ~20 requests per account)
//   npm run measure -- --full  -> counts + full download timing
import fs from "node:fs";
import { COMPANY_KEYS, COMPANIES, hubspotToken, type CompanyKey } from "../lib/companies";
import { HubSpotClient } from "../lib/hubspot/client";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

const OBJECTS = ["contacts", "companies", "deals", "emails", "calls", "meetings", "notes", "tasks"];

async function count(hs: HubSpotClient, obj: string): Promise<number | string> {
  try {
    const r = await hs.request<{ total: number }>(`/crm/v3/objects/${obj}/search`, {
      method: "POST",
      body: { limit: 1, properties: ["hs_object_id"] },
    });
    return r.total;
  } catch (e) {
    return `error: ${(e as Error).message.slice(0, 120)}`;
  }
}

async function measure(company: CompanyKey, full: boolean) {
  const name = COMPANIES[company].name;
  let token: string;
  try {
    token = hubspotToken(company);
  } catch (e) {
    console.log(`\n${name}: ${(e as Error).message}`);
    return;
  }
  const hs = new HubSpotClient(token);
  console.log(`\n=== ${name} ===`);
  const results: Record<string, number | string> = {};
  for (const obj of OBJECTS) results[obj] = await count(hs, obj);
  try {
    const owners = await hs.request<{ results: unknown[] }>(`/crm/v3/owners?limit=100`);
    results.owners = owners.results.length;
  } catch (e) {
    results.owners = `error: ${(e as Error).message.slice(0, 120)}`;
  }
  console.table(results);

  const pages = ["contacts", "companies", "deals", "emails", "calls"].reduce(
    (n, o) => n + (typeof results[o] === "number" ? Math.ceil((results[o] as number) / 100) : 0),
    0,
  );
  console.log(`Estimated list requests for a full download: ~${pages} (+ associations/metadata)`);

  if (full) {
    const { buildSnapshot } = await import("../lib/hubspot/snapshot");
    const t = Date.now();
    const s = await buildSnapshot(company);
    console.log(
      `Full download: ${((Date.now() - t) / 1000).toFixed(1)} s, ${s.requestCount} requests, ` +
        `${s.contacts.length} contacts, ${s.companies.length} companies, ${s.deals.length} deals, ` +
        `${s.emails.length} emails, ${s.calls.length} calls, ${s.owners.length} owners, ` +
        `${(JSON.stringify(s).length / 1e6).toFixed(1)} MB JSON`,
    );
    const withPrimary = s.contacts.filter((c) => c.primaryCompanyId).length;
    console.log(`Contacts with a Primary company: ${withPrimary} / ${s.contacts.length}`);
    const outcomes = s.calls.reduce<Record<string, number>>((m, c) => ((m[c.dispositionLabel ?? "(empty)"] = (m[c.dispositionLabel ?? "(empty)"] ?? 0) + 1), m), {});
    console.log("Call outcomes:", outcomes);
    const dirs = s.emails.reduce<Record<string, number>>((m, e) => ((m[e.direction ?? "(empty)"] = (m[e.direction ?? "(empty)"] ?? 0) + 1), m), {});
    console.log("Email directions:", dirs);
    if (s.warnings.length) console.log("Warnings:", s.warnings);
  }
}

(async () => {
  const full = process.argv.includes("--full");
  for (const c of COMPANY_KEYS) await measure(c, full);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

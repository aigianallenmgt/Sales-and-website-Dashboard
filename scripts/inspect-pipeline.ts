// Dev helper: prints pipeline/deal/list facts used to design Phase 2 metrics.
import fs from "node:fs";
import { COMPANY_KEYS, COMPANIES, hubspotToken } from "../lib/companies";
import { HubSpotClient } from "../lib/hubspot/client";
import { buildSnapshot } from "../lib/hubspot/snapshot";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

(async () => {
  for (const c of COMPANY_KEYS) {
    console.log(`\n=== ${COMPANIES[c].name} ===`);
    const t0 = Date.now();
    const s = await buildSnapshot(c);
    console.log(`download ${((Date.now() - t0) / 1000).toFixed(1)} s, ${s.requestCount} requests; lists: ${s.lists.map((l) => `${l.name.slice(0, 28)} members=${l.memberIds.length}/${l.size}`).join("; ")}; warnings: ${s.warnings.length}`);
    for (const p of s.pipelines) {
      console.log(`Pipeline "${p.label}" (${p.id})`);
      for (const st of p.stages) {
        const inStage = s.deals.filter((d) => d.stageId === st.id).length;
        const withEntered = s.deals.filter((d) => d.enteredStage[st.id]).length;
        console.log(`  ${st.label.padEnd(28)} prob=${st.probability} closed=${st.isClosed} won=${st.isWon} deals=${inStage} enteredDates=${withEntered}`);
      }
    }
    const types = s.deals.reduce<Record<string, number>>((m, d) => ((m[d.dealtype ?? "(empty)"] = (m[d.dealtype ?? "(empty)"] ?? 0) + 1), m), {});
    console.log("Deal types:", types, "labels:", s.labels.dealtype);
    console.log("Deals with amount:", s.deals.filter((d) => d.amount !== null).length, "/", s.deals.length,
      "| with contacts:", s.deals.filter((d) => d.contactIds.length).length, "| with companies:", s.deals.filter((d) => d.companyIds.length).length);
    const ind = s.companies.reduce<Record<string, number>>((m, x) => ((m[x.industry ?? "(empty)"] = (m[x.industry ?? "(empty)"] ?? 0) + 1), m), {});
    console.log("Industries:", Object.keys(ind).length, "distinct;", "empty:", ind["(empty)"] ?? 0, "| unlabeled values:", Object.keys(ind).filter((k) => k !== "(empty)" && !s.labels.industry[k]));
    // Lists (segments)
    const hs = new HubSpotClient(hubspotToken(c));
    try {
      const r = await hs.request<{ lists: { listId: string; name: string; processingType: string; objectTypeId: string; additionalProperties?: Record<string, string> }[]; total: number; hasMore: boolean }>(
        `/crm/v3/lists/search`, { method: "POST", body: { offset: 0, count: 500, additionalProperties: ["hs_list_size"] } });
      const contactLists = r.lists.filter((l) => l.objectTypeId === "0-1");
      console.log(`Lists: total=${r.total} hasMore=${r.hasMore} contactLists=${contactLists.length}`);
      for (const l of contactLists.slice(0, 12)) console.log(`  ${l.processingType.padEnd(8)} size=${l.additionalProperties?.hs_list_size} ${l.name}`);
    } catch (e) { console.log("Lists error:", (e as Error).message); }
  }
})();

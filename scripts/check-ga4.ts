// Dev helper: verifies GA4 access for both properties and that the dimension
// combinations the dashboard uses are accepted.  npx tsx scripts/check-ga4.ts
import fs from "node:fs";
import { COMPANY_KEYS, COMPANIES } from "../lib/companies";
import { ga4Property, runReports } from "../lib/ga4/client";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

(async () => {
  for (const c of COMPANY_KEYS) {
    try {
      const p = ga4Property(c);
      const [kpi, weeks, combo] = await runReports(p, [
        {
          dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
          metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "screenPageViews" }, { name: "bounceRate" }],
        },
        {
          dateRanges: [{ startDate: "365daysAgo", endDate: "today" }],
          dimensions: [{ name: "isoYearIsoWeek" }],
          metrics: [{ name: "sessions" }],
          limit: "3",
        },
        {
          // event-scoped pagePath combined with session-scoped filters
          dateRanges: [{ startDate: "90daysAgo", endDate: "today" }],
          dimensions: [{ name: "pagePath" }, { name: "deviceCategory" }, { name: "sessionSource" }, { name: "country" }, { name: "browser" }],
          metrics: [{ name: "screenPageViews" }, { name: "bounceRate" }],
          limit: "3",
        },
      ]);
      console.log(`${COMPANIES[c].name}: OK`);
      console.log("  30d KPIs:", kpi.rows?.[0]?.metricValues?.map((m) => m.value).join(" | "), "(sessions | users | pageviews | bounceRate)");
      console.log("  weeks:", weeks.rows?.map((r) => r.dimensionValues?.[0].value).join(", "), "rowCount", weeks.rowCount);
      console.log("  combo rows:", combo.rowCount, JSON.stringify(combo.rows?.[0]?.dimensionValues?.map((d) => d.value)));
    } catch (e) {
      console.log(`${COMPANIES[c].name}: ERROR ${(e as Error).message}`);
    }
  }
})();

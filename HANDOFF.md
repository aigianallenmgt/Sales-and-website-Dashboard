# HANDOFF — Allen MGT private dashboard

This file lets another developer or AI finish the project without the original conversation.
Update it at the end of every phase and before any long step.

## 1. Goal (summary of the brief)

Private Next.js dashboard deployed on Vercel, UI entirely in English. Single login. Two independent
HubSpot + GA4 accounts (**GVL Poly** default, **NorthStar MedTech**); their data is never mixed.
Single screen: header (logos + 3 global filters: date range, company, view), top area 65% (KPIs/charts,
internal scroll), thin grey shadow line, bottom area 35% (table with own scroll, sticky header and
first column). Pipeline view = HubSpot; Website view = GA4. Click-to-filter on every value. Read-only
against HubSpot. Full brief rules are restated in section 8.

## 2. Status by phase

| Phase | Scope | Status |
|---|---|---|
| 1 | Login, 65/35 layout, header + filters, HubSpot connection, volume measurement, contacts table | **Done** (emails blocked by scope, see below) |
| 2 | Pipeline KPIs, charts, click-to-filter | **Done** |
| 3 | Activity per salesperson, Active/Inactive accounts | **Done** |
| 4 | Website view (GA4) | **Done** |
| 5 | Marketing email (optional) | **Done** |
| 6 | README (Vercel, env vars, CNAME), final HANDOFF | **Done** (deployment itself is done by the user, see README) |

### Phase 1 — done so far
- Next.js 16.5 App Router + TypeScript scaffold (no Tailwind; plain CSS in `app/globals.css`).
- Login page `/login`, `POST /api/auth/login` (env `DASH_USER` / `DASH_PASS`, constant-time compare),
  signed HS256 JWT cookie `dash_session` (7 days, httpOnly), `POST /api/auth/logout`.
- `proxy.ts` (Next 16's renamed middleware) protects every route except `/login`, the login API and
  static logo files. `/api/cron/*` also accepts `Authorization: Bearer $CRON_SECRET`.
- Header with logo placeholders (auto-switch to images when files appear in `/public/logos`),
  date range (7d / 30d / 90d / Year = year-to-date / Custom), company, view, sign out.
- 65/35 layout, divider, mobile stacking (<900px).
- Filter model + chips + "Clear filters" (`lib/filters.ts`, `components/FilterBar.tsx`).
- Contacts table component: virtualised rows, sticky header + first column, sort, search, selected row grey.
- Rate-limited, retrying, read-only HubSpot client (`lib/hubspot/client.ts`).

- HubSpot snapshot download (`lib/hubspot/snapshot.ts`), 15-min in-memory cache with stale-while-revalidate
  (`lib/hubspot/cache.ts`), contacts API `GET /api/hubspot/contacts?company=&range=&from=&to=&f=field:value`.
- Table computation (`lib/compute/contacts.ts`, `lib/compute/indexes.ts`), click-to-filter on table values.
- Volume measurement script: `npm run measure` (counts via Search API totals) and `npm run measure -- --full`
  (times a full snapshot download, prints call outcome and email direction breakdowns).
- Mock mode: `HUBSPOT_MOCK=1` in `.env.local` (ignored in production) serves a synthetic snapshot
  (`lib/hubspot/mock.ts`) to test the UI without tokens.
- Tested locally with mock data: login (wrong + right password), redirect to /login, API 401 without cookie,
  table render (3,900 rows, virtualised), sticky header/first column, sort, search, industry filter chip,
  "Emails opened" column omitted, `next build` passes.

### Volume measurement (2026-12-04, `npm run measure -- --full`)

| Object | GVL Poly | NorthStar MedTech |
|---|---|---|
| Contacts | 3,975 (3,857 with Primary company) | 4,001 (3,868 with Primary company) |
| Companies | 1,360 | 642 |
| Deals | 46 | 204 |
| Logged calls | 754 | 67 |
| Logged emails | blocked: missing scope | blocked: missing scope |
| Meetings / notes / tasks (not used) | 315 / 408 / 1,089 | 29 / 375 / 258 |
| Owners (active / incl. archived) | 8 / 21 | 7 / 9 |
| Full download | 12.3 s, 77 requests, 1.3 MB | 13.5 s, 68 requests, 1.2 MB |

**Decision:** a full download fits easily within a Vercel function (300 s max on Hobby) → **15-minute
in-memory cache** (stale-while-revalidate), no Cron/Blob needed. Re-measure once emails are readable.

### Phase 1 — waiting on the user
- Add scope **`sales-email-read`** (or `crm.objects.emails.read`) to both private apps; HubSpot's 403 lists
  `sales-email-read`, `crm.schemas.emails.read`, `crm.objects.emails.read` as alternatives. Then re-run
  `npm run measure -- --full` and record the email volume above.

### Real-data findings
- Call outcomes: most calls have **no outcome** (GVL 635/754, NorthStar 54/67) → "Unknown outcome".
  Custom outcomes seen: "Follow-up Required" (10), "Meeting Booked" (1) → currently Unknown.
- Lead Status: the dropdowns hold custom options (Target … Win, Legacy, Loss/…), but almost all contacts
  carry HubSpot's **old default values** no longer in the dropdown (GVL: New 935, Attempted to Contact 746,
  In Progress 77 …; only 1 contact on a new status; NorthStar: 7 on new statuses). These show HubSpot's
  original default labels (`LEGACY_LEAD_STATUS_LABELS`). Enum values are matched to dropdown options
  ignoring case/punctuation (`enumNormalizer`).
- Contacts API payload is columnar (`columns` + `data`) to stay far below Vercel's 4.5 MB response cap
  (≈1.1 MB per account).

### Phase 2 — Pipeline view (built 2026-12-04)
- API `GET /api/hubspot/pipeline?company=&range=&f=` → `PipelineResponse` (`lib/types.ts`), computed in
  `lib/compute/pipeline.ts`. UI: `components/PipelineTop.tsx` + `components/charts/*` (Panel, BarList, Funnel,
  IndustryPerformance). Bars are HTML/CSS (clickable, colour + darker border, faded grey when a sibling is selected).
- KPIs: Weighted pipeline (Σ amount × stage probability, open deals, current), Open deals value (current),
  Closed-won revenue (won deals whose close date is in range), Companies in pipeline (distinct companies on open
  deals; sub-line counts open deals with no company), Win rate (won / (won+lost) closed in range), Sales velocity
  (avg days createdate → Closed Won, won in range), Avg deal size New Business / Existing Business (won in range;
  untyped won deals counted in the sub-line). Active vs Inactive accounts KPI → Phase 3.
- **Close date** = date the deal entered its current closed stage (dealstage history), fallback `closedate`.
- **Stage history:** deals are listed with `propertiesWithHistory=dealstage` (page size 50); entry date per stage =
  earliest history timestamp with that value; `hs_v2_date_entered_*` only fills gaps (NorthStar has none of those
  calculated properties populated; GVL partially).
- **Funnel:** per pipeline (selector, default = largest cohort). Cohort = deals *created in the range* in that
  pipeline. Stages = open stages + won stage in display order (lost excluded). A deal "reached" a stage if it ever
  entered it or any later stage (skipped stages count). Conversion = reached(i)/reached(i-1).
- Charts: Companies by Industry (current), Contacts by Lead Status (dropdown order, then legacy, then "No Lead
  Status"), Contacts by Owner (contact owner), Performance by Industry (deals closed in range grouped by the
  industry of the deal's associated companies; deals with no company → "No company / industry"), Segment lists
  (contact lists: members among filtered contacts + HubSpot `hs_list_size`; clickable → `list` filter via
  memberships API).
- **Filter mapping** (`lib/compute/entityFilters.ts`): each field maps onto contacts / companies / deals.
  Companies take contact-only fields (Lead Status, Lifecycle, List) through contacts whose Primary company they
  are. Deals honour stage, type, owner (deal owner), company/industry/account status (via associated companies);
  Lead Status / Lifecycle / List are **not honoured** by deal blocks → they show "Not affected by this filter".
  Each chart ignores filters on its own concept so siblings stay visible (faded).
- Switching company clears filters and clears displayed data (no mixing while loading).
- Cache is versioned (`SNAPSHOT_SCHEMA` in `lib/hubspot/cache.ts`) — bump it when the Snapshot shape changes.
- Data notes: GVL has 2 deal pipelines; only 5/46 GVL deals and 50/204 NorthStar deals have an associated company,
  13/46 and 51/204 have contacts. Amounts are formatted as USD (account currency not fetched).
- Tested in browser on real data (both accounts): KPIs, all 6 panels, industry + lead-status filters combined,
  faded siblings, "Not affected" notes, table follows filters, company switch clears filters, 65/35 split with no
  page scroll at 1440×900, `next build` passes.

### Phase 3 — Activity & accounts (built 2026-12-04)
- **Sales users:** `seatNames` is only returned by the date-versioned Users API `GET /settings/users/2026-09`
  (`/settings/v3/users` omits it). Observed values: `sales-enterprise`, `core`, `partner`, `view-only`.
  Sales seat = any `sales-*`. Owner ↔ user via `owner.userId`. Stored as `Snapshot.salesOwnerIds`
  (null if the Users API fails → panel falls back to all active owners and says so).
  GVL sales users: Melissa Ham, Jason Cargill. NorthStar: David Sonderby, Brad Knight, Jason Cargill, Gian Nardulli.
- **Activity per salesperson** (`PipelineResponse.activity`, `components/charts/SalesActivity.tsx`): per Sales
  user, in the date range, by engagement owner: emails sent (logged `EMAIL` direction), connected / unconnected /
  unknown-outcome calls (inbound + outbound). Filters: owner = engagement owner (own concept → faded siblings);
  all other fields apply through the engagement's associated contacts. Full-width panel at the bottom of the grid.
- **Active vs Inactive accounts** (`PipelineResponse.accounts`, `AccountsKpi` in `PipelineTop.tsx`): companies,
  last 90 days counted from today, independent of the date range (`lib/compute/indexes.ts`). Active = ≥1
  associated contact (any association) with a logged incoming email or a connected call in that window. Both
  values clickable (`accountStatus` filter).
- **Emails unavailable handling:** `Snapshot.emailsAvailable=false` when the emails download fails → table omits
  Emails sent / Emails replied / Last reply columns, activity shows "N/A" for emails, accounts KPI says
  "calls only". These come back automatically once the scope works (cache refresh ≤15 min).
- Tested on real data: GVL year → Melissa Ham 42 connected / 37 unconnected / 444 unknown calls; Active 9 /
  Inactive 1,351 companies; Active filter → 22 contacts, deal KPIs and activity narrow, Inactive fades.
  NorthStar: Active 4 / Inactive 638 unchanged between 30d and year (range-independent, as specified).

### Phase 4 — Website view (built 2026-12-04)
- GA4 Data API v1beta over REST, no Google SDK: `lib/ga4/client.ts` signs a service-account JWT (RS256, `jose`),
  exchanges it at `https://oauth2.googleapis.com/token` (scope `analytics.readonly`), calls
  `POST /v1beta/properties/{id}:batchRunReports` (≤5 reports per call; split automatically).
- `lib/ga4/website.ts` (server) + `lib/ga4/shared.ts` (constants/types safe for the client).
  15-min in-memory cache per request key (errors are not cached).
- API: `GET /api/ga4/website?company=&range=&f=` → KPIs (sessions, totalUsers, screenPageViews, bounceRate
  [0–1 fraction]) + top-10 pages by pageviews, devices/browsers/sources(sessionSource)/countries by sessions.
  `GET /api/ga4/trend?company=&metrics=a,b&breakdown=&f=` → weekly series (`isoYearIsoWeek`, Monday labels) for the
  last 12 months counted from today (never the date range). With a breakdown: top 5 values over the 12 months
  (rates ranked by visits), one series each, single metric. Without breakdown: several metrics allowed; a
  percentage metric with an absolute one goes on a right-hand axis.
- Website filter fields: page, device, browser, source, country (`WEBSITE_FIELDS` in `lib/filters.ts` →
  GA4 `inListFilter`s AND-ed). Each top chart ignores its own dimension (faded siblings); the trend applies all.
  **Switching view clears filters** (pipeline and website filters are different concepts).
- UI: `components/WebsiteTop.tsx`, `components/WebsiteTrend.tsx`, `components/charts/DevicePie.tsx` (Recharts),
  `components/charts/palette.ts`. Empty dimension values show "(not set)".
- Dev helper: `npx tsx scripts/check-ga4.ts` tests access + dimension combinations for both properties.
- Tested (NorthStar): KPIs, all charts, dual axis (Visits + Bounce rate), breakdown by Device, Desktop click
  filters top charts + trend, Mobile fades. `next build` passes.
- GVL Poly GA4 first returned 403 (service account not yet a Viewer). **Resolved**: access works for both properties
  (re-checked 2026-12-04 with `scripts/check-ga4.ts`).
- Both GA4 properties hold very little data (GVL: 4 visits in 30 days, pages `/`, `/agri-poly`,
  `/settings/developer-tools`; NorthStar: 5). If the live websites get more traffic, check that `GA4_PROPERTY_*`
  point to the production properties and that the GA4 tag is installed on the live sites.
- NorthStar GA4 holds almost no data yet (4 sessions in 30 days, a single week with data in 12 months).

### Phase 5 — Marketing email (built 2026-12-04)
- Shown in the Pipeline view's top area, below the pipeline blocks (section "Marketing email").
- Endpoints (legacy v3, both verified 200 on both accounts; current docs checked 2026-12-04):
  `GET /marketing/v3/emails?includeStats=true` (per-email `stats.counters`), `GET /marketing/v3/campaigns?properties=hs_name`,
  `GET /marketing/v3/campaigns/{id}/reports/revenue?attributionModel=LINEAR&startDate&endDate` (one call per campaign).
  Date-versioned equivalents: `/marketing/emails/2026-09`, `/marketing/campaigns/2026-09/...`.
- Server: `lib/hubspot/marketing.ts` (email + campaign lists cached 15 min; revenue cached per range),
  `lib/hubspot/marketingShared.ts` (types, `ATTRIBUTION_MODEL`). API: `GET /api/hubspot/marketing?company=&range=&f=`.
  UI: `components/MarketingSection.tsx`.
- Emails counted: type ≠ TICKET_EMAIL, `counters.sent > 0`, `publishedAt` inside the date range. Per-email stats are
  **lifetime** totals (an automated email keeps sending after its publish date).
- **CTOR** = `counters.click ÷ counters.open`. These are unique-recipient counts: HubSpot's own ratios match
  (`openratio = open ÷ delivered`, `clickthroughratio = click ÷ open`), and its help defines those as recipients
  who opened/clicked. The docs do not state "unique" explicitly; this was verified on live data. KPI = Σclicks ÷ Σopens.
- **Unsubscribe rate** = `unsubscribed ÷ delivered` (matches HubSpot's `unsubscribedratio`).
- **Campaign-attributed revenue**: HubSpot campaign revenue report, model **LINEAR** (the API's default and the
  campaign UI default). Change `ATTRIBUTION_MODEL` to use another model. Per HubSpot KB, revenue attribution needs
  **Marketing Hub Enterprise** (Professional for the basic campaign revenue report). The API returns 200 with zeros
  otherwise, so $0 can mean "no attributed deals" or "tier does not support it".
- Filter: clicking a campaign (revenue bar, or an email's campaign tag) adds a **Campaign** chip. It narrows the
  emails and KPIs; all other blocks and the table show "Not affected by this filter". Pipeline filters show
  the same note on the marketing section.
- Real data: GVL Poly has 2 sent automated emails (Nov 3, 2026; CTOR 68% and 11%, unsubscribe 0.34% / 0.41%),
  neither linked to a campaign, and 1 campaign with $0 attributed revenue. NorthStar: no sent marketing
  emails and no campaigns → empty states.
- Dev helper: `npx tsx scripts/inspect-marketing.ts` prints the stats keys of sent emails (GVL).

### Phase 6 — README and deployment prep (2026-12-04)
- `README.md`: local run, every env var, HubSpot private-app scopes, GA4 service-account setup, Vercel deployment
  (dashboard and CLI), custom subdomain via CNAME, production notes.
- `next.config.ts`: `outputFileTracingIncludes` adds `public/logos/**` to the `/` function bundle, because
  `app/page.tsx` checks for logo files on disk at request time and `public/` is otherwise only on the CDN.
  Verified in `.next/server/app/page.js.nft.json`.
- Not done by me (needs the user's accounts): creating the Vercel project, entering env vars there, DNS record.
  After the first deploy, check: login works, both companies load, Website view loads for NorthStar, logos show.

### After Phase 6 — multiple users (2026-12-04)
- `lib/users.ts`: users come from `DASH_USERS` (JSON object, user → password) plus the optional
  `DASH_USER`/`DASH_PASS`. Names are case-insensitive. Everyone has the same access.
- Login (`app/api/auth/login/route.ts`) looks up the user and compares the password in constant time. An unknown
  user is compared against a dummy value, and a bad `DASH_USERS` value returns 500 (details in the server log).
- `verifySessionToken` also checks that the token's user is still configured, so removing a user ends their
  session immediately.
- Tested with a script (scratchpad, not committed): several users, case-insensitive e-mail, wrong password,
  unknown user, removed user's session rejected, malformed JSON, single-user fallback. The existing session
  still works in the browser.

### Still blocked (user side)
- **Logged emails: still 403** on both accounts after the user added the scope (2026-12-04 00:30). HubSpot
  requires one of `sales-email-read`, `crm.schemas.emails.read`, `crm.objects.emails.read`. The token value did
  not change (expected for private apps), so the scope change was probably not saved/committed in the private app.
  Re-checked after Phase 3 and again in Phase 6 (2026-12-04): still 403 on both ("This app hasn't been granted all
  required scopes"). Until fixed, email columns are omitted and Active accounts rely on connected calls only.
  Nothing to change in code: once the scope works, emails load on the next cache refresh (≤15 min).
  Where to fix: HubSpot → **Development → Legacy apps** → app → Edit app → Scopes (private apps are now "legacy
  apps"; creating new ones is disabled since Oct 2026; HubSpot's replacement is Service Keys, untested here).
- **Vercel plan:** Vercel's Terms allow Hobby only for personal/non-commercial use → use **Pro** for this dashboard.
- **Deployment:** no git remote and no Vercel project yet; the user does this (README sections 3 and 4).

## 3. Architecture & file map

```
app/
  layout.tsx, globals.css         root layout + all styles
  page.tsx                        server: detects logo files, renders <Dashboard/>
  login/page.tsx                  login form (client)
  api/auth/login|logout/route.ts  session cookie
  api/hubspot/contacts/route.ts   table rows (columnar) for company+range+filters
  api/hubspot/pipeline/route.ts   Pipeline KPIs + charts
  api/hubspot/marketing/route.ts  Marketing email KPIs + per-email + campaign revenue
  api/ga4/website|trend/route.ts  Website view (GA4)
components/
  Dashboard.tsx                   client state: company, view, range, filters; fetches data
  Header.tsx                      logos + three global filters
  FilterBar.tsx                   chips + Clear filters
  ContactsTable.tsx               virtualised sortable/searchable table
  PipelineTop.tsx                 Pipeline KPIs + chart panels
  MarketingSection.tsx            Marketing email (Phase 5)
  WebsiteTop.tsx, WebsiteTrend.tsx Website view
  charts/Panel.tsx, BarList.tsx, Funnel.tsx, IndustryPerformance.tsx
lib/
  companies.ts                    company keys -> env var names
  session.ts                      JWT sign/verify, safeEqual
  range.ts                        date range presets -> [fromMs, toMs)
  filters.ts                      filter model, URL encoding, toggle
  types.ts                        API response shapes
  hubspot/client.ts               fetch wrapper: 90 req/10s, 6 concurrent, retry on 429/5xx
  hubspot/snapshot.ts             full account download -> Snapshot; hubspot/model.ts types
  hubspot/cache.ts                15-min in-memory cache (versioned); hubspot/mock.ts synthetic data
  compute/indexes.ts              lookup maps + Active accounts; compute/entityFilters.ts filter mapping
  compute/contacts.ts             table rows; compute/pipeline.ts KPIs/charts
  hubspot/marketing.ts            marketing emails + campaign revenue; marketingShared.ts types
  ga4/client.ts, website.ts, shared.ts  GA4 auth + reports
  format.ts                       number/currency formatting
proxy.ts                          auth gate (Next 16 "proxy" = middleware)
scripts/measure-volume.ts         record counts per object (+ --full download timing)
scripts/inspect-pipeline.ts       dev helper: pipelines, stage-date coverage, deal types, lists
scripts/check-ga4.ts, inspect-marketing.ts  dev helpers
public/logos/                     allen-mgt.*, gvl-poly.*, northstar.* (user supplies)
```

Tokens are read only in server code (`lib/companies.ts#hubspotToken`). The browser only calls `/api/*`.

## 4. Environment variables

See `.env.example`. Local values go in `.env.local` (git-ignored).

| Var | Purpose |
|---|---|
| DASH_USER, DASH_PASS | single login |
| DASH_USERS | several logins, JSON `{"user-or-email":"password"}` on one line (added after Phase 6) |
| SESSION_SECRET | ≥32 random chars, signs the session cookie |
| HUBSPOT_TOKEN_GVL, HUBSPOT_TOKEN_NORTHSTAR | private-app tokens (read scopes only) |
| GA4_PROPERTY_GVL, GA4_PROPERTY_NORTHSTAR | numeric GA4 property IDs (Phase 4) |
| GOOGLE_SERVICE_ACCOUNT_JSON | service account key JSON, one line (Phase 4) |
| CRON_SECRET | (only if snapshot sync is needed) Vercel Cron auth |

## 5. Data definitions (from the brief)
- Contact → company: association labelled **Primary** only. None → "No primary company recorded".
- Lead Status (contact), Industry (company): show dropdown labels.
- Connected / Unconnected / Unknown outcome calls (unknown never counted as unconnected).
- Active account: company with ≥1 associated contact who in the last 90 days from TODAY replied to an
  email (logged incoming email) or had a connected call. Independent of the date filter.
- Weighted pipeline = Σ amount × stage probability (Pipelines API), open deals.
- Closed-won revenue = Σ amount of deals closed won within the date range. No gross margin.
- Sales velocity = avg days createdate → Closed Won. Conversion / win rate from stage-entry dates.
- Avg deal size = avg amount of won deals by dealtype (New Business / Existing Business).
- Sales users = users with a Sales seat (Users API).
- Table: contact set never changes with the date range; only activity counts. No activity → 0 / "N/A".
- Interpretation choices: "Year" preset = year to date. Open deals / amount / current stage / account
  status in the table are current state (not range dependent).

## 6. Known issues / decisions
- Project lives in a OneDrive folder; `node_modules` and `.next` get synced by OneDrive. Slow, and `next build`
  can fail with `EPERM ... unlink .next/...` while the dev server runs or OneDrive holds files: stop the dev
  server, delete `.next`, rebuild. Pausing OneDrive sync while developing helps. A git remote is not set up yet
  (needed for Vercel's Git import).
- **API versions:** code uses HubSpot legacy paths (`/crm/v3/...`, `/crm/v4/associations/...`,
  `/calling/v1/dispositions`). HubSpot's current version is date-based (`/crm/objects/2026-09/...`); legacy
  paths are supported until **September 2027**. Migrate before then (shapes mostly identical; verify).
- **Primary company:** v3 list responses carry no typeId/label, so primary is read from
  `POST /crm/v4/associations/contacts/companies/batch/read` (1,000 inputs per call, per-input paging),
  `HUBSPOT_DEFINED` typeId **1** = Primary (279 = unlabeled).
- **Emails opened:** HubSpot docs show no per-email open property for logged one-to-one emails → column
  omitted (server sends `unavailableColumns: ["emailsOpened"]`).
- **Call outcomes:** labels from `GET /calling/v1/dispositions` (legacy, still available) with fallback to the
  documented default GUIDs. Mapping (`classifyOutcome` in `lib/hubspot/snapshot.ts`): Connected → connected;
  Busy / No answer / Left voicemail / Wrong number → unconnected; **Left live message**, empty, or any
  other label → Unknown outcome.
- Emails: `hs_email_direction` EMAIL = sent, INCOMING_EMAIL = reply, FORWARDED_EMAIL ignored.
- Stage-entry dates (Phase 2): `hs_v2_date_entered_{stageId}`. Per HubSpot KB these need Pro/Enterprise and
  can be switched off for newer stages; v2 does not backfill skipped stages. Check coverage with real data.
- Sales seats (Phase 3): Users API exposes `seatNames` (string array); values not documented — inspect.
  The `/seats` endpoint needs a billing write scope → not used (read-only app).
- Date ranges are resolved on the server in its local time zone (UTC on Vercel).
- Active accounts use any contact→company association (not only Primary); the table's Account status
  shows the status of the contact's Primary company.

## 6b. HubSpot private-app scopes (read only)
crm.objects.contacts.read, crm.objects.companies.read, crm.objects.deals.read, crm.objects.owners.read,
crm.schemas.contacts.read, crm.schemas.companies.read, crm.schemas.deals.read, sales-email-read (logged
emails), crm.objects.calls.read / crm.objects.emails.read if offered in the UI, crm.lists.read (Phase 2),
settings.users.read (Phase 3; verified working). Phase 5: marketing.email.read (or `content`),
marketing.campaigns.read, marketing.campaigns.revenue.read (the three endpoints already return 200 on both accounts).

## 7. Run & test locally (full guide: README.md)
```
npm install
copy .env.example .env.local   # then fill values
npm run dev                    # http://localhost:3000
npm run typecheck
```

## 8. Brief rules to keep honouring
- Never write to HubSpot. Check current HubSpot/Google docs for every endpoint + scope before use.
- If a metric is not feasible, say so in one line and skip it; never invent substitutes.
- Top area: numbers/charts only. Table: only per-row data (no rankings, averages, % of total).
- Blocks that cannot honour a filter show "Not affected by this filter".
- Design: white bg, black text, greys for borders/shadows only; colour (blue, green, red, orange,
  yellow) only for data, always with a darker border of the same hue. Selected filter value coloured,
  siblings faded grey. Selected table row light grey.
- Do not build: Prospecting Agent metrics, Search keywords, Gross margin.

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
| 1 | Login, 65/35 layout, header + filters, HubSpot connection, volume measurement, contacts table | **Built; waiting on email scope + user OK** |
| 2 | Pipeline KPIs, charts, click-to-filter | Not started |
| 3 | Activity per salesperson, Active/Inactive accounts | Not started |
| 4 | Website view (GA4) | Not started |
| 5 | Marketing email (optional) | Not started |
| 6 | README (Vercel, env vars, CNAME), final HANDOFF | Not started |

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

## 3. Architecture & file map

```
app/
  layout.tsx, globals.css         root layout + all styles
  page.tsx                        server: detects logo files, renders <Dashboard/>
  login/page.tsx                  login form (client)
  api/auth/login|logout/route.ts  session cookie
  api/hubspot/contacts/route.ts   (pending) table rows for company+range+filters
components/
  Dashboard.tsx                   client state: company, view, range, filters; fetches data
  Header.tsx                      logos + three global filters
  FilterBar.tsx                   chips + Clear filters
  ContactsTable.tsx               virtualised sortable/searchable table
lib/
  companies.ts                    company keys -> env var names
  session.ts                      JWT sign/verify, safeEqual
  range.ts                        date range presets -> [fromMs, toMs)
  filters.ts                      filter model, URL encoding, toggle
  types.ts                        API response shapes
  hubspot/client.ts               fetch wrapper: 90 req/10s, 6 concurrent, retry on 429/5xx
proxy.ts                          auth gate (Next 16 "proxy" = middleware)
scripts/measure-volume.ts         (pending) record counts per object per account
public/logos/                     allen-mgt.*, gvl-poly.*, northstar.* (user supplies)
```

Tokens are read only in server code (`lib/companies.ts#hubspotToken`). The browser only calls `/api/*`.

## 4. Environment variables

See `.env.example`. Local values go in `.env.local` (git-ignored).

| Var | Purpose |
|---|---|
| DASH_USER, DASH_PASS | single login |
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
- Project lives in a OneDrive folder; `node_modules` and `.next` get synced by OneDrive. Harmless but slow;
  pausing OneDrive sync while developing helps.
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
settings.users.read (Phase 3). Phase 5 (marketing email) scopes TBD.

## 7. Run & test locally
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

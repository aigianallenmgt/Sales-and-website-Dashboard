# Allen MGT Dashboard

Private sales and website dashboard for **GVL Poly** and **NorthStar MedTech**.

- **Pipeline view:** HubSpot KPIs, charts, activity per salesperson, active accounts, marketing email, contacts table.
- **Website view:** Google Analytics 4.

Built with Next.js 16 (App Router) and deployed on Vercel. The app is **read-only**: it never writes to HubSpot or Google. API tokens stay on the server, and the browser only talks to this app's own `/api/*` routes.

For architecture, data definitions, decisions and open issues, see [HANDOFF.md](HANDOFF.md).

---

## 1. Run locally

Requirements: Node.js 20.12 or later (tested with Node 26), npm.

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in the values (section 2)
npm run dev                         # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm run measure` | Record counts per HubSpot object, both accounts (`-- --full` times a full download) |
| `npx tsx scripts/check-ga4.ts` | Tests GA4 access for both properties |
| `npx tsx scripts/inspect-pipeline.ts` | Dev helper: pipelines, stage-date coverage, deal types, lists |
| `npx tsx scripts/inspect-marketing.ts` | Dev helper: marketing email stats keys |

To test the UI without HubSpot tokens, add `HUBSPOT_MOCK=1` to `.env.local`. Mock mode is ignored in production.

> The project folder is inside OneDrive. If `next build` fails with `EPERM ... .next`, stop the dev server, delete the `.next` folder and build again. Pausing OneDrive sync while developing also helps.

---

## 2. Environment variables

The same variables are needed locally (`.env.local`, never committed) and on Vercel (Project → Settings → Environment Variables). `.env.example` lists them all.

| Variable | Required | What to put in it |
|---|---|---|
| `DASH_USERS` | yes, or `DASH_USER`/`DASH_PASS` | Several logins with the same access. A JSON object on one line mapping user name or e-mail to password, e.g. `{"ana@allenmgt.com":"pw1","luis@allenmgt.com":"pw2"}`. User names are case-insensitive |
| `DASH_USER`, `DASH_PASS` | optional | One extra login (the original single-user setup). Works together with `DASH_USERS` |
| `SESSION_SECRET` | yes | Random string of 32 characters or more. Signs the session cookie. Changing it signs everyone out |
| `HUBSPOT_TOKEN_GVL` | yes | GVL Poly HubSpot private-app access token |
| `HUBSPOT_TOKEN_NORTHSTAR` | yes | NorthStar MedTech HubSpot private-app access token |
| `GA4_PROPERTY_GVL` | for Website view | Numeric GA4 property ID (GA4 Admin → Property details), e.g. `123456789` |
| `GA4_PROPERTY_NORTHSTAR` | for Website view | Same, for NorthStar |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | for Website view | The full service-account JSON key, pasted on **one line** |
| `CRON_SECRET` | no | Not used today. Only needed if a Vercel Cron route is added later (`/api/cron/*`) |
| `HUBSPOT_MOCK` | no | `1` = synthetic data, local development only |

**Managing users.**
- **To add someone,** add an entry to `DASH_USERS`.
- **To remove someone,** delete their entry. Their open session stops working on the next request; on Vercel that happens after a redeploy.
- Use long, unique passwords: there is no limit on login attempts.

Generate a `SESSION_SECRET` in PowerShell:

```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})
```

### HubSpot access tokens (one per account, read scopes only)

The app uses each account's **private app** token (HubSpot now calls these "legacy apps").

**Where the app is.** In each HubSpot account, go to **Development → Legacy apps**, open the app, then the **Auth** tab, then **Show token**. You must be a super admin.

**Changing scopes.** Open the app, click **Edit app**, open the **Scopes** tab, change the scopes and save. The token value stays the same. HubSpot's docs don't name the save button.

**New accounts.** Since October 2026, HubSpot no longer lets you create new private apps; existing ones keep working. HubSpot's replacement is **Service Keys** (Development → Keys → Service keys). This app has not been tested with a service key.

Scopes the app needs:

- `crm.objects.contacts.read`, `crm.objects.companies.read`, `crm.objects.deals.read`, `crm.objects.owners.read`
- `crm.schemas.contacts.read`, `crm.schemas.companies.read`, `crm.schemas.deals.read`
- `crm.lists.read` (segment lists)
- `settings.users.read` (Sales seats)
- `sales-email-read` or `crm.objects.emails.read` (logged emails; **still missing on both accounts**), and calls read access if offered
- `marketing.email.read` (or `content`), `marketing.campaigns.read`, `marketing.campaigns.revenue.read` (marketing email)

### Google Analytics 4

1. In Google Cloud, create a service account, enable the **Google Analytics Data API**, and create a JSON key.
2. In **each** GA4 property: Admin → Property access management → add the service account's e-mail (`…@….iam.gserviceaccount.com`) with the **Viewer** role.
3. Put the property IDs in `GA4_PROPERTY_*` and the key in `GOOGLE_SERVICE_ACCOUNT_JSON`.

---

## 3. Deploy on Vercel

Checked against Vercel's docs on 2026-12-04.

### Plan

Vercel's Terms of Service allow the **Hobby** (free) plan only for personal or non-commercial use. A company dashboard should run on **Pro**.

Hobby has two other limits:
- It cannot deploy from a private repository owned by a GitHub organization.
- On Hobby, commit authors must be the owner of the Hobby team.

The app itself fits either plan's limits:
- The slowest routes declare `maxDuration = 300`. Hobby allows up to 300 s; Pro allows up to 800 s.
- Responses stay under the 4.5 MB function limit: the contacts table is sent in a compact column format, about 1.1 MB.

### Option A — from a Git repository (recommended)

1. Push this folder to a **private** Git repository (GitHub, GitLab or Bitbucket). `.env.local` is git-ignored and must never be pushed.
2. In Vercel, click **New Project**, then import the repository.
   - The Framework Preset is detected as **Next.js**.
   - Leave the build settings at their defaults (`npm run build`).
3. Before the first deploy, open **Environment Variables** on the same page and add every variable from section 2.
   - Mark them as **Production** and **Preview**.
   - Set the tokens, `DASH_PASS`, `SESSION_SECRET` and `GOOGLE_SERVICE_ACCOUNT_JSON` to type **Secret**, which makes them write-only after saving.
   - For `GOOGLE_SERVICE_ACCOUNT_JSON`, paste the whole key file's contents; multi-line JSON is fine here.
4. Click **Deploy**.
   - The `main` branch (else `master`, else the repository's default branch) becomes Production.
   - Every other branch gets a Preview URL.
5. Open the production URL, sign in, and check:
   - both companies load (the first load takes 10–20 s while HubSpot data downloads);
   - the Website view works;
   - the logos show.

### Option B — from your computer with the Vercel CLI

```powershell
npm i -g vercel
```
```powershell
vercel login
```
```powershell
vercel link
```

Add each variable. The CLI asks for the value, so it doesn't end up in your shell history:

```powershell
vercel env add DASH_USER --environment production,preview
```

For the Google key, read the value from the downloaded key file. The `<` redirect needs cmd, hence `cmd /c`:

```powershell
cmd /c "vercel env add GOOGLE_SERVICE_ACCOUNT_JSON --environment production,preview < C:\path\to\key.json"
```

Deploy to production:

```powershell
vercel --prod
```

`vercel` without `--prod` creates a Preview deployment. The first deployment of a new project is always Production.

### After deploying

- **Changing a variable** only applies to **new** deployments. Redeploy afterwards: Deployments → ⋯ → Redeploy, or `vercel --prod`.
- **Deployment Protection.** The default "Standard Protection" puts Vercel's login in front of Preview URLs only. The production domain is protected by this app's own login (`DASH_USER` / `DASH_PASS`).
- **Region.** Functions run in `iad1` (Washington, D.C.) by default. You can change it under Settings → Functions → Function Regions.

---

## 4. Custom subdomain (CNAME)

Use this to serve the dashboard at an address like `dashboard.allenmgt.com`, where the domain's DNS is hosted somewhere other than Vercel.

1. In Vercel: open the project, go to **Settings → Domains → Add**, enter the subdomain, and save.
2. Vercel shows the DNS record to create. It is a **CNAME** whose target is **specific to your project**, for example `d1d4fc829fe7bc7c.vercel-dns-017.com.`
   - Copy the value exactly as shown, including the trailing dot.
   - Don't use `cname.vercel-dns.com` from older guides.
3. At your DNS provider, add:

   | Type | Name / Host | Value / Target | TTL |
   |---|---|---|---|
   | CNAME | `dashboard` | the value Vercel shows | 60 s while setting up, raise later (e.g. 3600) |

   If a record already exists for that name, first lower its TTL to 60 s and wait for the old TTL to pass, then replace it.
4. Vercel checks the record and updates the domain's status. Once it is verified, it issues an HTTPS certificate (Let's Encrypt), usually within minutes. You can also check from the CLI:

   ```powershell
   vercel domains verify dashboard.allenmgt.com --project <project-name>
   ```

5. Possible issues:
   - **Domain used in another Vercel account:** Vercel asks for a **TXT** record at `_vercel.allenmgt.com`. Add it; this lets the project use the subdomain without moving the domain.
   - **The domain has CAA records:** they must allow `letsencrypt.org`.
   - **The domain is behind Cloudflare:** set the record to "DNS only" (grey cloud).

---

## 5. Notes for production

- **Data freshness.** HubSpot data is downloaded in full (about 10–15 s per account) and kept in memory for 15 minutes. After that it is refreshed in the background while the previous copy is served. The first request after a new deployment or a cold start waits for the download. GA4 and marketing reports are cached for 15 minutes as well.
- **Security.**
  - The session cookie is httpOnly, `Secure` in production, lasts 7 days and is signed with `SESSION_SECRET`.
  - `proxy.ts` blocks every page and API route without a valid session.
  - Every request checks that the session's user is still configured.
  - There is no rate limit on login attempts, so use strong passwords.
- **Logos.** Put `allen-mgt`, `gvl-poly` and `northstar` files (`.svg`, `.png`, `.webp` or `.jpg`) in `public/logos/`, then commit and redeploy. Until then, text placeholders are shown.
- **HubSpot API versions.** The app uses HubSpot's legacy `v3`/`v4` paths, which are supported until September 2027. See HANDOFF.md before that date.

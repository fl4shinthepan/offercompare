# OfferCompare

**MIS 325 final project** — a web app that helps law school applicants compare admissions offers, estimate three-year attendance costs, and see how scholarship changes would affect what they pay.

> Compare your offers. Understand your costs. Choose with confidence.

OfferCompare is an **educational planning tool**. All results are estimates based on what the user enters. It is not an official financial aid service and does not give financial advice.

**Live app:** https://offercompare-gray.vercel.app (API: https://offercompare-api.vercel.app/api/health)
**Repository:** https://github.com/fl4shinthepan/offercompare

---

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, homepage, footer, FastAPI health check | ✅ Done |
| 2 | Supabase schema, email/password auth, RLS | ✅ Done |
| 3 | Law school management (CRUD) | ✅ Done |
| 3.5 | Law school directory: search + autofill, school-color badges | ✅ Done |
| 4 | Financial offer entry (scholarship details, Year 1–3 costs) | ✅ Done |
| 4.5 | Published cost-of-attendance prefill; tuition-only / living-only option | ✅ Done |
| 5 | Python financial calculations (`Decimal`) | ✅ Done |
| 6 | Side-by-side comparison | ✅ Done |
| 7 | Scholarship scenarios | ✅ Done |
| 8 | Testing and refinement | ✅ Done |
| 9 | GitHub + Vercel deployment | ✅ Done |

## The problem

Applicants often hold several offers with different tuition, living costs, scholarships and renewal conditions. The school with the biggest scholarship is not always the cheapest. Most people compare offers in spreadsheets and scattered PDFs. OfferCompare puts everything in one place and does the math consistently.

**Target users:** prospective law students who have received admissions and scholarship offers from more than one school.

## Features (planned MVP)

- Email + password registration and login (no email confirmation step)
- Personal dashboard of law schools and admissions status
- Scholarship and financial aid details per school
- Three years of tuition, fees and living expenses
- Python-calculated annual and three-year totals, net cost, and funding gap
- Side-by-side comparison of 2–4 schools
- Scholarship scenarios: lost after Year 1, reduced 50%, or custom amounts

## Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | **Next.js 16** (App Router), React 19, TypeScript, Tailwind CSS 4 | Pages, forms, navigation, displaying results |
| Backend | **Python + FastAPI**, Pydantic | Validation, CRUD, authorization checks, **all financial calculations** (using `Decimal`) |
| Database | **Supabase PostgreSQL** with Row Level Security | Persistent, per-user data |
| Auth | **Supabase Auth** (email + password) | Accounts and sessions |
| Source control | **GitHub** (public repository) | Code and history |
| Hosting | **Vercel** | Runs both the Next.js site and the FastAPI API |

## Architecture

```
 Browser
   │  1. Log in (email + password)
   ▼
 Next.js frontend ──────────────► Supabase Auth
   │   (session kept in cookies via @supabase/ssr)
   │
   │  2. fetch("/api/...", Authorization: Bearer <access token>)
   ▼
 FastAPI backend (Python)
   │  3. Verify the JWT against Supabase's public signing keys (JWKS)
   │  4. Query Supabase *as that user* (publishable key + user's token)
   ▼
 Supabase PostgreSQL ── Row Level Security: user_id = auth.uid()
```

- **Next.js never calculates money.** It sends inputs to FastAPI and displays the results Python returns.
- **FastAPI never trusts a user ID from the browser.** It reads the user's identity from the verified token.
- **Row Level Security is a second lock.** Even if a backend query were wrong, Postgres only returns rows owned by the logged-in user. The backend uses the publishable key + the user's token, never a secret/service-role key, for normal CRUD.

### Deployment

Two Vercel projects connected to this one GitHub repository:

| Vercel project | Root Directory | Framework |
|---|---|---|
| `offercompare` (frontend) → https://offercompare-gray.vercel.app | `frontend` | Next.js (auto-detected) |
| `offercompare-api` (backend) → https://offercompare-api.vercel.app | `backend` | FastAPI (auto-detected from `app/main.py`) |

The frontend calls the API through `NEXT_PUBLIC_API_BASE_URL`, and the API only accepts browser requests from origins listed in `ALLOWED_ORIGINS` (CORS).

**Production environment variables** (set in each Vercel project's Settings → Environment Variables; never committed):

| Project | Variable | Value |
|---|---|---|
| `offercompare-api` | `APP_ENV` | `production` |
| `offercompare-api` | `ALLOWED_ORIGINS` | `https://offercompare-gray.vercel.app` (Production only) |
| `offercompare-api` | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | from the Supabase project (publishable key, never the secret key) |
| `offercompare` | `NEXT_PUBLIC_API_BASE_URL` | `https://offercompare-api.vercel.app` |
| `offercompare` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same Supabase values |

`NEXT_PUBLIC_` values are built into the site, so changing one needs a **redeploy** of the frontend. Changing `ALLOWED_ORIGINS` needs a redeploy of the API. Every push to `main` redeploys both projects automatically. In Supabase → Authentication → URL Configuration, the Site URL is the live app address; email confirmation stays off.

Vercel also offers **Services** (one project, `vercel.json` routes `/api/*` to Python and everything else to Next.js). It is currently in **beta**, so this project uses the generally available two-project setup. The code keeps every backend route under `/api`, so switching to Services later only requires adding a `vercel.json`.

## Repository structure

```
offercompare/
├── frontend/                  Next.js app (Vercel project #1)
│   ├── app/                   Routes: /, /login, /register, /dashboard, /settings,
│   │                          /schools/new, /schools/[schoolId], /schools/[schoolId]/edit,
│   │                          /schools/[schoolId]/offer, 404, errors
│   ├── proxy.ts               Runs before each request: refreshes session, guards private pages
│   ├── components/
│   │   ├── layout/            SiteHeader, SiteFooter ("Made for MIS 325.")
│   │   ├── auth/              LoginForm, RegisterForm, SignOutButton, FormField
│   │   ├── dashboard/         DashboardView, DashboardCard
│   │   ├── offers/            OfferEditor (offer + Year 1–3 costs form), OfferSummary (detail page)
│   │   ├── schools/           SchoolForm, SchoolCard, SchoolDetail, EditSchool, StatusBadge,
│   │   │                      SchoolBadge (monogram), DirectoryCombobox (searchable picker)
│   │   ├── status/            ApiStatus (health check)
│   │   └── ui/                LoadingState, ErrorMessage, ConfirmDeleteDialog, Notice
│   ├── lib/
│   │   ├── api/client.ts      The single place that calls FastAPI (adds Bearer token)
│   │   ├── api/schools.ts     Typed school/dashboard API functions
│   │   ├── api/directory.ts   Typed directory search
│   │   ├── api/offers.ts      Typed offer/costs API functions (money as strings)
│   │   ├── badge.ts           Badge initials + WCAG contrast helpers
│   │   ├── format.ts          Date and money display formatting
│   │   ├── supabase/          Browser client, server client, proxy session helper
│   │   ├── auth.ts            getOptionalUser() / requireUser() for Server Components
│   │   └── validation.ts      Email, password and safe-redirect checks
│   ├── tests/                 Vitest tests
│   └── .env.example
├── backend/                   FastAPI app (Vercel project #2)
│   ├── app/
│   │   ├── main.py            FastAPI app, CORS, error handler
│   │   ├── config.py          Settings from environment variables
│   │   ├── security/auth.py   Verifies Supabase JWTs (JWKS, ES256)
│   │   ├── models/            Pydantic schemas (validation): schools.py, directory.py, offers.py
│   │   ├── services/          supabase_service.py (per-request client), school_service.py (CRUD),
│   │   │                      offer_service.py (offer/costs upserts), directory_service.py (search),
│   │   │                      db_errors.py (safe error messages)
│   │   └── routers/           health.py, me.py, schools.py, offers.py, directory.py
│   ├── scripts/               build_directory_seed.py (CSV → seed SQL)
│   ├── tests/                 pytest unit tests + tests/integration (live Supabase)
│   ├── requirements.txt       Runtime deps (installed by Vercel)
│   ├── requirements-dev.txt   + uvicorn, pytest (local only)
│   ├── .python-version        Python version for Vercel
│   └── .env.example
├── supabase/migrations/       SQL migrations (run in the Supabase SQL Editor)
├── supabase/data/             law_school_directory.csv (directory source data)
├── docs/HANDOFF.md            Development handoff: status, decisions, gotchas
├── PROJECT_SPEC.md            Full project requirements
└── README.md
```

## The required footer

Every page shows **`Made for MIS 325.`**

- It is defined once in `frontend/components/layout/SiteFooter.tsx`.
- It is rendered once in `frontend/app/layout.tsx` (the root layout that wraps every page, including login, register, 404 and error pages).
- `frontend/app/global-error.tsx` replaces the root layout when the layout itself crashes, so it renders the footer too.
- `frontend/tests/footer.test.tsx` checks the exact wording, checks both files render it, and fails if any other file defines its own `<html>` layout that could skip the footer.

## Environment variables

Real values go in `frontend/.env.local` and `backend/.env` (both git-ignored). Copy the `.env.example` files to start.

| Variable | Where | Public? | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | frontend | Public | URL of the FastAPI backend |
| `NEXT_PUBLIC_SUPABASE_URL` | frontend | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | frontend | Public | `sb_publishable_...` key |
| `ALLOWED_ORIGINS` | backend | Not secret | Comma-separated frontend URLs allowed by CORS |
| `SUPABASE_URL` | backend | Not secret | Supabase project URL; FastAPI also derives the JWKS URL and token issuer from it |
| `SUPABASE_PUBLISHABLE_KEY` | backend | Not secret | Used with the user's token so RLS applies |
| `APP_ENV` | backend | Not secret | `development` or `production` |

Anything starting with `NEXT_PUBLIC_` is bundled into browser JavaScript — never put a secret there. The Supabase **secret** key (`sb_secret_...`) bypasses RLS and is **not used** by this app for user data.

## Local development

Requirements: Node.js 20+, Python 3.12+.

**1. Backend (FastAPI)** — terminal 1:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Check it: http://localhost:8000/api/health — interactive API docs: http://localhost:8000/api/docs

**2. Frontend (Next.js)** — terminal 2:

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The **System status** card on the homepage should say "Python API is online". If the backend is stopped it shows an error with a **Try again** button.

## Testing

Backend unit tests (pytest; no network needed):

```bash
cd backend && source .venv/bin/activate && pytest
```

Backend **live** integration tests. These run against the Supabase project in `backend/.env`. They create two fictional test users the first time and save their generated passwords to the git-ignored `backend/.test-accounts.local.json`:

```bash
cd backend && source .venv/bin/activate && RUN_LIVE_TESTS=1 pytest tests/integration -v
```

The live tests cover: sign-up returning a session with no email confirmation, password login, wrong passwords being rejected, FastAPI verifying real tokens, `/api/me`, users unable to read, update, delete or forge each other's rows, composite foreign keys, money/year constraints, cascade deletes, sign-out revoking the refresh token, and offer/cost saving through the API (exact cents, NULL vs $0, upserts, another user getting 404).

Frontend (Vitest):

```bash
cd frontend && npm test
```

Type check and lint:

```bash
cd frontend && npx tsc --noEmit && npm run lint
```

### Manual test checklist

Some checks are easier by hand than in code (PROJECT_SPEC §13). Use fictional data only. Last full run: 2026-12-07, local dev servers, desktop and 375 px phone width.

**Demo scenario (PROJECT_SPEC §14)**, entered through the forms:

- [x] School A: tuition $60,000, other $20,000, scholarship $30,000 per year → $80,000 expenses and $50,000 net per year; $240,000 and $150,000 over three years
- [x] School B: tuition $50,000, other $25,000, scholarship $20,000 per year → $165,000 three-year net
- [x] Compare A and B: A ($150,000) is highlighted as lowest, $15,000 less than B
- [x] Scenario B for School A (scholarship lost after Year 1): $210,000, +$60,000 (+40.0%)
- [x] Scenario C (cut 50%) $180,000; scenario D with $40,000 / $35,000 gives $135,000 (−$15,000)
- [x] Edit School A's scholarship to $10,000 per year → net cost becomes $210,000, and B becomes the lowest in the comparison
- [x] Scenarios never change the saved offer

**Accounts and sessions**

- [x] Registration gives an immediate session, with no confirmation email (live test `test_signup_gives_immediate_session`)
- [x] Signed-out visitors are sent to `/login` from `/dashboard`, `/settings`, `/schools/new`, `/compare`, `/scenarios`
- [x] Signed-in visitors see "Go to your dashboard" on the homepage, and `/login` and `/register` send them to the dashboard
- [ ] An expired session sends the user to `/login?expired=1` with a "Your session expired" notice (the redirect is in `lib/api/client.ts`, and the backend rejects expired tokens in `test_expired_token_is_rejected`; not re-run by hand in Phase 8)
- [x] Log out, log back in, and confirm schools and offers are still there (checked by the project owner on the live site, 2026-12-07)

**Footer**: confirm it reads exactly `Made for MIS 325.`

- [x] `/` homepage
- [x] `/login`, `/register`
- [x] `/dashboard`, `/settings`
- [x] `/schools/new`, `/schools/<id>`, `/schools/<id>/edit`, `/schools/<id>/offer`
- [x] `/compare`, `/scenarios`
- [x] Any unknown URL (custom 404)

**Forms and errors**

- [x] Negative or malformed amounts show a message next to the field
- [x] Blank amounts are shown as "—" and flagged as incomplete, never treated as $0
- [x] Pages work at 375 px without sideways scrolling

## Supabase setup

To run OfferCompare against your own Supabase project:

1. Create a project at https://supabase.com/dashboard.
2. **Project Settings → API Keys**: copy the **Project URL** (just `https://<ref>.supabase.co`, not the `/rest/v1` endpoint) and the **publishable** key (`sb_publishable_...`). Put them in `frontend/.env.local` and `backend/.env`.
3. **Disable email confirmation:** Authentication → Sign In / Providers → **Email** → turn **off** “Confirm email” → Save. New users then get a session immediately after signing up.
4. **Password rules (recommended):** on the same Email provider page, set minimum password length to **8** and require **lowercase, uppercase and digits**. This matches the register form and enforces it on the server too.
5. **Create the tables:** SQL Editor → New query → paste all of `supabase/migrations/20261206000001_initial_schema.sql` → Run.
6. **Load the law school directory:** run `supabase/migrations/20261207000001_law_school_directory.sql`, then `supabase/migrations/20261207000002_seed_law_school_directory.sql` (both in the SQL Editor, in that order). The seed can be re-run safely; it updates existing rows.
7. **Load the published costs of attendance:** run `supabase/migrations/20261208000001_law_school_costs.sql`, then `supabase/migrations/20261208000002_seed_law_school_costs.sql`. The seed is re-runnable.
8. **Add the "what counts" setting:** run `supabase/migrations/20261209000001_offer_cost_scope.sql` (adds `offers.cost_scope`).

**Security trade-off:** with email confirmation off, someone could register with an address they don't own. That is acceptable for this educational prototype; a production app should turn confirmation back on.

## Database schema

| Table | Purpose | Key rules |
|---|---|---|
| `schools` | One row per law school a user tracks: name, city, state, website, admission status, offer date, deposit deadline, notes | Status limited to the 7 allowed values; `website_url` must start with http(s) |
| `offers` | The current financial offer for a school: scholarship type, renewal conditions, minimum GPA, duration, deposit amount, notes | One offer per school; FK `(school_id, user_id)` → `schools` |
| `annual_costs` | Year 1–3 tuition, fees, living costs, scholarships, grants, personal contribution | `academic_year` 1–3, unique per offer; all money ≥ 0; FK `(offer_id, user_id)` → `offers` |
| `law_school_costs` | Each directory school's published one-year cost of attendance (2026-27), one row per tuition rate (`all`, or `resident`/`nonresident`; Canada: `quebec`/`canadian`/`domestic`/`international`), with the source URL and notes | **Read-only** for signed-in users. FK → `law_school_directory` (cascade). Unique `(directory_school_id, tuition_category)`. Amounts ≥ 0 or `NULL` (not published) |
| `law_school_directory` | Shared reference list of ABA-approved U.S. law schools and Canadian law faculties: name, badge abbreviation, city, state/province, website, official colors | **Read-only** for signed-in users (SELECT grant + policy only); no access for anonymous visitors. Colors must be `#RRGGBB`. Unique `(name, country)` |

`offers.cost_scope` is `all` (default), `tuition_only` or `living_only`. It marks which expense lines count toward the school's totals. Excluded amounts are kept, not deleted.

`schools.directory_school_id` optionally links a user's school to a directory entry (`ON DELETE SET NULL`); `schools.country` is `US` or `CA`. Schools entered manually leave both empty.

**Directory data:** `supabase/data/law_school_directory.csv` is the reviewable source. `backend/scripts/build_directory_seed.py` checks it (required fields, valid colors and regions, no duplicates) and generates the seed migration:

```bash
cd backend && .venv/bin/python -m scripts.build_directory_seed
```

**Cost-of-attendance data:** `supabase/data/law_school_costs.csv` is the reviewable source. `backend/scripts/build_costs_seed.py` validates it and generates the seed. The checks are: the school must be in the directory; the categories must be valid for the country, with resident/nonresident in pairs; there must be one year per school; and amounts must be in plausible ranges. Run it with `cd backend && .venv/bin/python -m scripts.build_costs_seed`. Notes on the data:
- Figures were collected by hand from each school's official page, once. The app never fetches or scrapes school websites.
- The off-campus budget is used where a school lists several. Canadian amounts are in CAD and are not converted.
- Some schools publish only a per-credit price. Their tuition is estimated as rate × 30 credits (15 fall + 15 spring), and the row's note says so.
- A note also flags rows where the school's page doesn't state a year.
- Schools with no official figures simply have no prefill.

The badge is a **monogram in the school's official colors**, not the school's logo: logos are trademarks and shouldn't be redistributed in a public repo. Colors come from each university's brand guide or its Wikipedia infobox; `colors_verified = false` marks rows where no official source was found (those use the app's navy/teal).

- Money uses `NUMERIC(12,2)` (exact decimals). Money columns allow `NULL`, which means "unknown". `0` means "confirmed $0".
- Deleting a school deletes its offer and annual costs (`ON DELETE CASCADE`). Deleting a user deletes all their data.
- **Row Level Security** is on for all three tables. Every policy is `auth.uid() = user_id`, for signed-in users only. Anonymous visitors have no table privileges at all.
- Child tables use **composite foreign keys** that include `user_id`. You cannot attach an offer to another user's school, even if you know its ID.
- Admission status, offer date and deposit deadline live on `schools`, because the Add School form collects them. Scholarship details live on `offers`.

## How authentication works

1. **Register/Login:** the browser form calls Supabase Auth directly (`signUp` / `signInWithPassword`). `@supabase/ssr` stores the session in cookies.
2. **Proxy (`frontend/proxy.ts`):** runs before every page. It refreshes expiring tokens and redirects signed-out visitors from `/dashboard`, `/schools`, `/compare`, `/scenarios` and `/settings` to `/login`. Signed-in users are redirected away from `/login` and `/register`.
3. **Server Components** call `requireUser()`, which uses `getClaims()` to verify the token signature. Protected pages are checked twice: once in the proxy, once on the page.
4. **Calling Python:** `lib/api/client.ts` sends `Authorization: Bearer <access token>`.
5. **FastAPI** downloads Supabase's public keys from `/auth/v1/.well-known/jwks.json` (cached for 10 minutes). It checks the signature (ES256/RS256 only), expiry, audience (`authenticated`), issuer and role. Failures return `401`.
6. **Database access:** FastAPI creates a new Supabase client per request, using the publishable key plus the user's token, so Row Level Security applies. The secret/service-role key is never used.
7. **Sign out:** Supabase revokes the refresh token and the browser cookies are cleared.

**Known auth limitation:** after sign-out, an access token that was already issued stays technically valid until it expires (Supabase's default is 1 hour). FastAPI checks tokens locally for speed, so it does not ask Supabase whether the session was revoked. The browser no longer has the token, so a normal user cannot use it. A copied token would keep working until it expires.

## API reference

Interactive docs (when the backend is running): http://localhost:8000/api/docs. Every route except health requires `Authorization: Bearer <Supabase access token>`.

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/health` (also `/health`) | API is running | Public |
| GET | `/api/me` | Current user + school count | |
| GET | `/api/schools` | List my schools (newest first) | |
| POST | `/api/schools` | Add a school | `201`; unknown fields rejected; website gets `https://` if missing |
| GET | `/api/schools/{id}` | One school | `404` if missing **or owned by someone else**; `422` if the ID isn't a UUID |
| PATCH | `/api/schools/{id}` | Change only the fields sent | Sending `null` clears an optional field; name and status can't be cleared |
| DELETE | `/api/schools/{id}` | Delete a school | `204`; its offer and annual costs are deleted too |
| GET | `/api/dashboard` | Summary counts, the next 5 deposit deadlines, and the lowest complete 3-year net cost | The lowest net cost only considers U.S. schools whose inputs are all filled in (CAD isn't mixed with USD); `null` otherwise |
| GET | `/api/schools/{id}/offer` | The school's offer | `null` if none entered yet; `404` if the school isn't yours |
| PUT | `/api/schools/{id}/offer` | Create or replace the offer | Whole offer replaced; GPA 0–4.33; deposit ≥ 0; `cost_scope` `all`/`tuition_only`/`living_only` |
| GET | `/api/schools/{id}/costs` | Years 1–3 of costs and aid | Always 3 years; unknown amounts are `null`; `saved` is false until first save |
| PUT | `/api/schools/{id}/costs` | Create or replace all three years | Body `{"years": [3 entries]}`; saved in one statement; `409` if no offer yet |
| GET | `/api/schools/{id}/summary` | Calculated expenses, gift aid, net cost and funding gap, per year and over 3 years | `has_costs` is false until costs are saved. Each figure is `{value, complete, missing}`; `currency` is `USD` or `CAD`; includes a disclaimer |
| GET | `/api/schools/{id}/published-costs` | The linked directory school's published cost of attendance | `null` if the school isn't linked or has no data; options listed out-of-state first |
| POST | `/api/comparisons` | Compare 2–4 of your schools side by side | Body `{"school_ids": [...]}`. Fewer than 2, more than 4, duplicates or bad IDs → `422`; another user's school → `404`. Returns each school's status, deadline, Year 1–3 tuition & fees and scholarship, 3-year totals and renewal terms. `lowest_net_cost_school_ids` is empty, with a `ranking_note`, when ranking would mislead (blank amounts, no costs yet, or mixed USD/CAD) |
| POST | `/api/scenarios/calculate` | Hypothetical scholarship scenario for one school | Body `{"school_id", "scenario"}` with `scenario` = `original`, `lost_after_year_1`, `reduced_50` or `custom` (`custom` also needs `custom_year_2_scholarship` and `custom_year_3_scholarship`; other scenarios reject them → `422`). Only Years 2–3 scholarship change; the saved offer is never modified. Returns original vs revised totals, the dollar difference, the percent change (`null` when the original is $0 or an amount is blank) and a year-by-year breakdown. `409` if no costs saved; `404` if not your school |
| GET | `/api/directory?q=&country=` | Search the law school directory (max 25, A–Z) | Every word in `q` must match name, abbreviation, university, city or state/province; accents ignored. `country` is `US` or `CA` |
| GET | `/api/directory/{id}` | One directory entry | `404` if unknown |

**Money format.** Amounts are sent and returned as strings with two decimals (`"60000.50"`), never as floating-point numbers. Inputs may include `$` and commas (`"$60,000"`). A blank or `null` amount means *unknown* and stays `null`; `"0"` means a confirmed $0. Negative amounts, more than two decimal places, and values above $9,999,999,999.99 are rejected with a `422` that names the field (e.g. `years.1.housing`).

`POST`/`PATCH /api/schools` accept `directory_school_id` and `country`. An unknown directory ID returns `422`. School responses include `directory` (badge abbreviation and colors) when linked.

Validation errors return `422` with one message per field:

```json
{ "detail": "Please correct the highlighted fields.",
  "errors": { "name": "String should have at least 1 character" } }
```

Database errors map to safe messages: a `CHECK` violation becomes `422`, a duplicate becomes `409`, anything unexpected becomes `502`. Raw database details are never returned.

## How the calculations work

All of the math is in `backend/app/services/calculations.py`. It uses Python `Decimal` and is pure: no database access, and the frontend never recalculates. For each year:

| Figure | Formula |
|---|---|
| Total expenses | tuition + fees + housing + food + transportation + health insurance + other. Only the counted lines are included: "tuition and fees only" drops living costs, and "living costs only" drops tuition and fees |
| Gift aid | scholarship + other grants |
| Net cost | max(0, total expenses − gift aid) |
| Funding gap | max(0, net cost − personal contribution) |

Each three-year figure is the sum of the three yearly figures. For example, the three-year net cost adds up each year's net cost, so a large Year 1 scholarship can't hide Year 2–3 costs.

**Blank amounts are never treated as $0.** A figure with a blank input adds up only what was entered. It is marked `complete: false`, and `missing` lists each blank as a year plus a field. The school page marks such figures with `*` and names the blanks. An incomplete school is never shown as the cheapest. Enter `0` for anything that is truly $0.

The figures are estimates only. There is no loan interest, repayment or future-increase modeling.

## Known limitations

- **iCloud-synced folders:** if the project lives in an iCloud-synced Desktop or Documents folder, macOS can create copies like `routes.d 2.ts` inside `.next` or `node_modules`, which breaks type checking. Fix it by deleting `frontend/.next` and rebuilding, or move the project to a folder that doesn't sync.

- Educational prototype; figures are user-entered estimates.
- No email verification, password reset, loan interest, repayment, or inflation modeling in the MVP.

## Future improvements

- Saved named scholarship scenarios
- A Content-Security-Policy header (the app already sends `nosniff`, `X-Frame-Options: DENY`, a referrer policy and a permissions policy)
- Charts on the comparison page
- Password reset flow

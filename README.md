# OfferCompare

**MIS 325 final project** — a web app that helps law school applicants compare admissions offers, estimate three-year attendance costs, and see how scholarship changes would affect what they pay.

> Compare your offers. Understand your costs. Choose with confidence.

OfferCompare is an **educational planning tool**. All results are estimates based on what the user enters. It is not an official financial aid service and does not give financial advice.

**Live app:** _not deployed yet (Phase 9)_
**Repository:** https://github.com/fl4shinthepan/offercompare

---

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, homepage, footer, FastAPI health check | ✅ Done |
| 2 | Supabase schema, email/password auth, RLS | ✅ Done |
| 3 | Law school management (CRUD) | ⏳ Next |
| 4 | Financial offer entry | — |
| 5 | Python financial calculations | — |
| 6 | Side-by-side comparison | — |
| 7 | Scholarship scenarios | — |
| 8 | Testing and refinement | — |
| 9 | GitHub + Vercel deployment | — |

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

### Deployment plan

Two Vercel projects connected to this one GitHub repository:

| Vercel project | Root Directory | Framework |
|---|---|---|
| `offercompare` (frontend) | `frontend` | Next.js (auto-detected) |
| `offercompare-api` (backend) | `backend` | FastAPI (auto-detected from `app/main.py`) |

The frontend calls the API through `NEXT_PUBLIC_API_BASE_URL`, and the API only accepts browser requests from origins listed in `ALLOWED_ORIGINS` (CORS).

Vercel also offers **Services** (one project, `vercel.json` routes `/api/*` to Python and everything else to Next.js). It is currently in **beta**, so this project uses the generally available two-project setup. The code keeps every backend route under `/api`, so switching to Services later only requires adding a `vercel.json`.

## Repository structure

```
offercompare/
├── frontend/                  Next.js app (Vercel project #1)
│   ├── app/                   Routes: /, /login, /register, /dashboard, /settings, 404, errors
│   ├── proxy.ts               Runs before each request: refreshes session, guards private pages
│   ├── components/
│   │   ├── layout/            SiteHeader, SiteFooter ("Made for MIS 325.")
│   │   ├── auth/              LoginForm, RegisterForm, SignOutButton, FormField
│   │   ├── dashboard/         AccountConnection (calls protected /api/me)
│   │   ├── status/            ApiStatus (health check)
│   │   └── ui/                LoadingState, ErrorMessage
│   ├── lib/
│   │   ├── api/client.ts      The single place that calls FastAPI (adds Bearer token)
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
│   │   ├── services/supabase_service.py  Per-request Supabase client acting as the user
│   │   └── routers/           health.py, me.py (GET /api/me)
│   ├── tests/                 pytest unit tests + tests/integration (live Supabase)
│   ├── requirements.txt       Runtime deps (installed by Vercel)
│   ├── requirements-dev.txt   + uvicorn, pytest (local only)
│   ├── .python-version        Python version for Vercel
│   └── .env.example
├── supabase/migrations/       SQL migrations (run in the Supabase SQL Editor)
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

The live tests cover: sign-up returning a session with no email confirmation, password login, wrong passwords being rejected, FastAPI verifying real tokens, `/api/me`, users unable to read, update, delete or forge each other's rows, composite foreign keys, money/year constraints, cascade deletes, and sign-out revoking the refresh token.

Frontend (Vitest):

```bash
cd frontend && npm test
```

Type check and lint:

```bash
cd frontend && npx tsc --noEmit && npm run lint
```

### Manual footer checklist

Visit each page and confirm the footer reads exactly `Made for MIS 325.`:

- [ ] `/` homepage
- [ ] `/login`, `/register`
- [ ] `/dashboard`, `/settings`
- [ ] School pages, compare, scenarios (later phases)
- [ ] Any unknown URL (custom 404)

## Supabase setup

To run OfferCompare against your own Supabase project:

1. Create a project at https://supabase.com/dashboard.
2. **Project Settings → API Keys**: copy the **Project URL** (just `https://<ref>.supabase.co`, not the `/rest/v1` endpoint) and the **publishable** key (`sb_publishable_...`). Put them in `frontend/.env.local` and `backend/.env`.
3. **Disable email confirmation:** Authentication → Sign In / Providers → **Email** → turn **off** “Confirm email” → Save. New users then get a session immediately after signing up.
4. **Password rules (recommended):** on the same Email provider page, set minimum password length to **8** and require **lowercase, uppercase and digits**. This matches the register form and enforces it on the server too.
5. **Create the tables:** SQL Editor → New query → paste all of `supabase/migrations/20261206000001_initial_schema.sql` → Run.

**Security trade-off:** with email confirmation off, someone could register with an address they don't own. That is acceptable for this educational prototype; a production app should turn confirmation back on.

## Database schema

| Table | Purpose | Key rules |
|---|---|---|
| `schools` | One row per law school a user tracks: name, city, state, website, admission status, offer date, deposit deadline, notes | Status limited to the 7 allowed values; `website_url` must start with http(s) |
| `offers` | The current financial offer for a school: scholarship type, renewal conditions, minimum GPA, duration, deposit amount, notes | One offer per school; FK `(school_id, user_id)` → `schools` |
| `annual_costs` | Year 1–3 tuition, fees, living costs, scholarships, grants, personal contribution | `academic_year` 1–3, unique per offer; all money ≥ 0; FK `(offer_id, user_id)` → `offers` |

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

## Known limitations

- Educational prototype; figures are user-entered estimates.
- No email verification, password reset, loan interest, repayment, or inflation modeling in the MVP.

## Future improvements

- Saved named scholarship scenarios
- Charts on the comparison page
- Password reset flow

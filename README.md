# OfferCompare

**MIS 325 final project** — a web app that helps law school applicants compare admissions offers, estimate three-year attendance costs, and see how scholarship changes would affect what they pay.

> Compare your offers. Understand your costs. Choose with confidence.

OfferCompare is an **educational planning tool**. All results are estimates based on what the user enters. It is not an official financial aid service and does not give financial advice.

**Live app:** _not deployed yet (Phase 9)_
**Repository:** _public GitHub URL added once the repository is created_

---

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, homepage, footer, FastAPI health check | ✅ Done |
| 2 | Supabase schema, email/password auth, RLS | ⏳ Next |
| 3 | Law school management (CRUD) | — |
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
│   ├── app/                   Routes: layout.tsx, page.tsx, not-found.tsx, error.tsx, ...
│   ├── components/
│   │   ├── layout/            SiteHeader, SiteFooter ("Made for MIS 325.")
│   │   ├── status/            ApiStatus (health check)
│   │   └── ui/                LoadingState, ErrorMessage
│   ├── lib/api/client.ts      The single place that calls FastAPI
│   ├── tests/                 Vitest tests
│   └── .env.example
├── backend/                   FastAPI app (Vercel project #2)
│   ├── app/
│   │   ├── main.py            FastAPI app, CORS, error handler
│   │   ├── config.py          Settings from environment variables
│   │   └── routers/health.py  GET /api/health and /health
│   ├── tests/                 pytest tests
│   ├── requirements.txt       Runtime deps (installed by Vercel)
│   ├── requirements-dev.txt   + uvicorn, pytest (local only)
│   ├── .python-version        Python version for Vercel
│   └── .env.example
├── supabase/migrations/       SQL migrations (Phase 2)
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
| `NEXT_PUBLIC_SUPABASE_URL` | frontend | Public | Supabase project URL (Phase 2) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | frontend | Public | `sb_publishable_...` key (Phase 2) |
| `ALLOWED_ORIGINS` | backend | Not secret | Comma-separated frontend URLs allowed by CORS |
| `SUPABASE_URL` | backend | Not secret | Supabase project URL (Phase 2) |
| `SUPABASE_PUBLISHABLE_KEY` | backend | Not secret | Used with the user's token so RLS applies (Phase 2) |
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

Backend (pytest):

```bash
cd backend && source .venv/bin/activate && pytest
```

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
- [ ] `/login`, `/register` (Phase 2)
- [ ] `/dashboard`, school pages, compare, scenarios, settings (later phases)
- [ ] Any unknown URL (custom 404)

## Supabase setup (Phase 2 preview)

1. Create a project at https://supabase.com/dashboard.
2. **Project Settings → API Keys**: copy the Project URL and the **publishable** key (`sb_publishable_...`).
3. **Disable email confirmation:** Authentication → Sign In / Providers → **Email** → turn **off** “Confirm email” → Save. New users then get a session immediately after signing up.
4. Run the SQL files in `supabase/migrations/` in the **SQL Editor** (added in Phase 2).

**Security trade-off:** with email confirmation off, someone could register with an address they don't own. That is acceptable for this educational prototype; a production app should turn confirmation back on.

## Known limitations

- Educational prototype; figures are user-entered estimates.
- No email verification, password reset, loan interest, repayment, or inflation modeling in the MVP.

## Future improvements

- Saved named scholarship scenarios
- Charts on the comparison page
- Password reset flow

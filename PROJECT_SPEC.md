# OfferCompare — Project Specification (MIS 325)

This file records the project requirements. The README explains how to run the project; this file explains what it must do.

## 1. Purpose

A web-based law school financial offer comparison and decision-support platform. Users record admissions offers and scholarships, enter three years of costs, compare schools side by side, and test scholarship-loss scenarios. It is an **educational planning tool**, not an official financial aid or advisory service.

## 2. Mandatory technology

| Area | Requirement |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, responsive, reusable components |
| Backend | Python + FastAPI, Pydantic validation, `Decimal` for money |
| Business logic | **All** financial calculations, validation, CRUD, authorization and comparison logic live in Python. No calculation formulas duplicated in TypeScript |
| Database | Supabase PostgreSQL, relational design, PK/FK, constraints, Row Level Security |
| Auth | Supabase Auth, email + password only |
| Source control | **Public** GitHub repository named `offercompare` (fallback `offercompare-mis325`) |
| Hosting | Vercel for both frontend and backend (Vercel Services or two projects from one monorepo) |

Not allowed as substitutes: Flask/Django templates, Streamlit, other frontend frameworks, other hosting providers (unless technically necessary).

## 3. Authentication

- Register: email, password, confirm password → account created → **immediate access** to the dashboard.
- **No email confirmation.** Disable "Confirm email" in Supabase. No magic links, OTP, OAuth, phone, or mandatory MFA.
- Log in with email + password → dashboard. Sign out ends access to protected pages and API data.
- Session persists across refreshes using the current Supabase Next.js approach (`@supabase/ssr`).
- Strong passwords, validated email, generic error messages (do not reveal whether an account exists), no token exposure, duplicate-registration handling.
- Document the trade-off of disabling confirmation. Do not enable confirmation without the owner's approval.
- Password reset is not required for the MVP.

### Frontend → backend auth flow

1. User signs in via Next.js → Supabase Auth.
2. Next.js sends `Authorization: Bearer <access token>` to FastAPI.
3. FastAPI verifies the token with Supabase (JWKS / approved method) and identifies the user.
4. Database calls run under that user's identity (request-scoped client) so RLS applies.
5. Never trust a browser-supplied user ID. Never use a service-role/secret key for ordinary CRUD. No shared mutable auth state. Restrict CORS. Test auth in production.

## 4. Mandatory footer

Every page displays exactly: **`Made for MIS 325.`** — implemented once in a shared layout (`frontend/components/layout/SiteFooter.tsx`), never duplicated per page, never omitted from auth, 404 or error pages, and covered by a test or checklist.

## 5. Design

Dark navy, muted teal, slate gray, white/off-white backgrounds; modern type, rounded cards, subtle borders/shadows, consistent spacing, clear navigation, responsive. No clutter or excessive animation. Clearly distinguish estimated vs confirmed values. Useful even with only one school.

Suggested components: SiteHeader, SiteFooter, Navigation, DashboardCard, SchoolCard, SchoolForm, OfferForm, CostBreakdown, ComparisonTable, ScenarioSelector, LoadingState, ErrorMessage, ConfirmDeleteDialog. One centralized API client; no Next.js API routes that duplicate Python logic.

## 6. Pages

| Page | Contents |
|---|---|
| Home | Branding, tagline, purpose, features, register/login links, example comparison, estimates notice |
| Register | Email, password, confirm password; no "check your email" message |
| Login | Email, password, link to register |
| Dashboard | Cards: total schools, total offers, conditional scholarships, lowest three-year cost, upcoming deposit deadlines; school list with view/edit; add/enter/compare actions |
| Add/Edit school | School details |
| Offer entry | Scholarships, aid, three years of expenses |
| School detail | Status, offer info, estimated costs |
| Compare | 2–4 schools side by side |
| Scenarios | Scholarship retention/loss scenarios |
| Settings | Account info, sign out |
| 404 / error / empty states | With footer |

## 7. API (FastAPI)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` (also `/api/health`) | API is running |
| GET / POST | `/api/schools` | List / create user's schools |
| GET / PATCH / DELETE | `/api/schools/{school_id}` | Read / update / delete (cascades) |
| GET / PUT | `/api/schools/{school_id}/offer` | Read / upsert offer |
| GET / PUT | `/api/schools/{school_id}/costs` | Read / upsert three annual cost records |
| GET | `/api/schools/{school_id}/summary` | Calculated financial summary |
| POST | `/api/comparisons` | Compare selected school IDs |
| POST | `/api/scenarios/calculate` | Scenario results (never modifies saved offer) |

Status codes: 400, 401, 403, 404, 422, 500. No stack traces or secrets in responses. OpenAPI docs enabled; no diagnostic endpoints exposing secrets.

## 8. Data

**schools:** id (uuid PK), user_id, name (required), city, state, website_url, created_at, updated_at.
School-level fields also required by the feature list: admission status, offer date, deposit deadline, notes (stored on the school or offer record).

**offers** (one per school in MVP): id, user_id, school_id FK, admission_status, offer_received_date, scholarship_type (Guaranteed / Conditional / Other or Unknown), scholarship_conditions, minimum_renewal_gpa, deposit_amount, deposit_deadline, notes, timestamps.

**annual_costs:** id, user_id, offer_id FK, academic_year (1–3, unique per offer), tuition, mandatory_fees, housing, food, transportation, health_insurance, other_expenses, scholarship_amount, additional_grants, personal_contribution, timestamps.

**saved_scenarios** (optional, after MVP).

Admission statuses: Planning to Apply, Applied, Under Review, Accepted, Waitlisted, Rejected, Withdrawn.

Rules: UUID keys, foreign keys, NUMERIC currency, non-negative checks, unique (offer_id, academic_year), indexes, sensible cascade deletes, RLS on every table, owners-only policies, parent-child ownership validated, NULL (unknown) distinguished from 0. Delivered as SQL migration files.

## 9. Calculations (Python, `Decimal`)

Per year:
- Total Expenses = Tuition + Fees + Housing + Food + Transportation + Health Insurance + Other
- Gift Aid = Scholarships + Additional Grants
- Net Cost = max(0, Total Expenses − Gift Aid)
- Funding Gap = max(0, Net Cost − Personal Contributions)

Three-year totals = sum of each across Years 1–3.

Functions: `calculate_annual_expenses()`, `calculate_gift_aid()`, `calculate_annual_net_cost()`, `calculate_annual_funding_gap()`, `calculate_three_year_totals()`. Reject negatives/invalid numbers; handle missing values explicitly (never silently 0). No loan interest, repayment or inflation in MVP. Show an estimates disclaimer.

## 10. Scholarship scenarios (separate Python module)

- **A — Original offer:** recorded amounts all three years.
- **B — Lost after Year 1:** Year 1 unchanged; Years 2–3 scholarship = $0 (grants and contributions unchanged).
- **C — Reduced 50%:** Year 1 unchanged; Years 2–3 scholarship halved.
- **D — Custom:** user-entered Year 2 and Year 3 scholarship.

Outputs: original and revised three-year net cost, dollar difference, percentage difference (when meaningful), year-by-year breakdown. Saved offer is never modified. Label as hypothetical; not a prediction.

## 11. Comparison

2–4 schools; backend validates ownership and calculates. Show name, status, annual tuition & fees, annual scholarships, three-year expenses, three-year gift aid, three-year net cost, three-year funding gap, renewal conditions, deposit deadline. Highlight lowest net cost; explain missing data instead of ranking misleadingly. Charts optional, after core works.

## 12. Security

Frontend: Supabase SSR session handling, protected routes, no secrets in browser code, safe rendering, handle expired sessions.
Backend: verify tokens, enforce ownership, Pydantic validation, request-scoped auth, no internal errors leaked, restricted CORS (no wildcard in production).
Database: RLS everywhere, owner-only policies, no RLS bypass for normal use.
Repository: never commit `.env` files, keys, passwords, tokens, cookies, or real personal financial data. Provide `.env.example` files. Use fictional data in examples and tests.

## 13. Testing

pytest for backend: annual/three-year math, gift aid, net cost, funding gap, all scenarios, zero and full-tuition scholarships, missing and invalid values, decimal precision, unauthorized access, ownership, invalid IDs.
Frontend/integration: registration without confirmation, login, logout, protected pages, persistence, forms, offer editing, comparison results, clear errors, footer on every page. Use a manual checklist where automation is impractical. Never claim unexecuted tests passed.

## 14. Demonstration scenario (fictional data)

- **School A:** tuition $60,000, other $20,000, scholarship $30,000/yr → annual expenses $80,000, annual net $50,000, three-year expenses $240,000, three-year net $150,000.
- **School B:** tuition $50,000, other $25,000, scholarship $20,000/yr → three-year net $165,000.
- Comparison: A is $15,000 cheaper.
- A, scholarship lost after Year 1: $50,000 + $80,000 + $80,000 = $210,000 (+$60,000).
- Edit an offer → recalculation; log out/in → data persists; footer on every page; live on Vercel; public repo with no secrets.

## 15. Development phases

1. Setup & architecture · 2. Supabase & auth · 3. School management · 4. Offer entry · 5. Python calculations · 6. Comparison · 7. Scenarios · 8. Testing & refinement · 9. GitHub & Vercel deployment.

## 16. Out of scope for MVP (unless approved)

AI recommendations, LSAC/university integrations, scraping, negotiation automation, loan repayment modeling, employment stats, PDF/AI document parsing, email notifications, payments/subscriptions, admin dashboards, native mobile apps.

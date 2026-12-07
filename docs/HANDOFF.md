# OfferCompare — Development Handoff

A running record of what has been built, why, and how to pick the work back up.
**Read this first**, then `README.md` (setup, architecture, API) and `PROJECT_SPEC.md` (requirements).
Update this file at the end of every phase, in the same commit as the phase.

_Last updated: 2026-12-06 (Phase 3.5 done; Phase 4 next)_

---

## 1. Status at a glance

| Phase | Scope | Status | Commit |
|---|---|---|---|
| 1 | Setup, homepage, header/footer, FastAPI health check | ✅ Done | `1905d0d` |
| 2 | Supabase schema + RLS, email/password auth, token verification | ✅ Done | `786f656` |
| 3 | Law school CRUD, dashboard, delete dialog | ✅ Done | `389efa1` |
| 3.5 | Law school directory (ABA + Canada) with autofill and color badges | ✅ Done | see git log |
| 4 | Financial offer entry (scholarships, 3 years of costs) | ⏳ Next | — |
| 5 | Python financial calculations (`Decimal`) | — | — |
| 6 | Side-by-side comparison (2–4 schools) | — | — |
| 7 | Scholarship scenarios (A–D) | — | — |
| 8 | Testing and refinement | — | — |
| 9 | Vercel deployment (two projects) | — | — |

- **Repo:** https://github.com/fl4shinthepan/offercompare (public, branch `main`)
- **Local path:** `~/Desktop/MIS 325 Coursework/offercompare`
- **Supabase:** the hosted project is configured, migration `20261206000001_initial_schema.sql` has been run, and "Confirm email" is OFF (verified: `mailer_autoconfirm: true`).

---

## 2. How to run everything

```bash
# Backend (terminal 1)
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000
# Frontend (terminal 2)
cd frontend && npm run dev            # http://localhost:3000
```

Test commands:

| What | Command | Last result |
|---|---|---|
| Backend unit tests | `cd backend && .venv/bin/pytest -q` | 68 passed |
| Live Supabase tests | `cd backend && RUN_LIVE_TESTS=1 .venv/bin/pytest tests/integration -q` | 20 passed |
| Frontend tests | `cd frontend && npm test` | 19 passed |
| Types / lint / build | `cd frontend && npx tsc --noEmit && npm run lint && npm run build` | clean |

The live tests reuse two fictional accounts whose generated passwords live in the git-ignored `backend/.test-accounts.local.json`.

---

## 3. Environment facts and gotchas (important)

- **Next.js 16.5** with `cacheComponents: true` and `partialPrefetching: true` (from create-next-app).
  - The middleware file is now **`proxy.ts`** (`export async function proxy`).
  - Any Server Component that reads cookies/session must sit inside `<Suspense>`.
  - **Call `await io()` (from `next/cache`) before creating a Supabase server client**. Supabase reads `Date.now()` and Next otherwise throws "unstable value Date.now() while prerendering" (fixed in `lib/auth.ts`).
  - Error boundary props are `{ error: unknown, retry }` (not `reset`).
  - Route types (`PageProps<"/route">`, `LayoutProps`) are generated; run `npx next typegen` after adding dynamic routes.
  - Bundled docs live in `frontend/node_modules/next/dist/docs/`; read them, since APIs differ from older versions.
- **Supabase**
  - New key types: `sb_publishable_…` (public) and `sb_secret_…` (never used by this app).
  - Access tokens are **ES256**; FastAPI verifies them via JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.
  - `SUPABASE_URL` must be the bare project URL. The user originally pasted `/rest/v1/`; `config.py` now strips it.
  - The `@supabase/ssr` 0.12 `setAll(cookies, headers)` receives cache headers that must be copied onto the response (done in `lib/supabase/proxy.ts`).
- **Python:** a 3.14 venv at `backend/.venv`. `.python-version` = 3.14 for Vercel. The test client needs `httpx2` (not `httpx`) to avoid a Starlette deprecation warning.
- **macOS iCloud:** the Desktop is iCloud-synced and creates duplicate files like `routes.d 2.ts` / `websockets 2`. If `tsc` reports "Duplicate identifier", delete `frontend/.next` and rebuild, and check `find . -name '* [0-9]*' -not -path '*/node_modules/*'`.
- **Preview tooling:** `.claude/launch.json` starts the frontend. The backend can't start from the launcher (macOS permission), so run uvicorn via a shell instead.

---

## 4. Working agreements with the user

- The user is an MIS 325 student with introductory Python. **Explain** major concepts briefly and practically.
- **Ask before every `git push`.** Commits happen at the end of each phase (spec asks for useful commit messages).
- Use fictional data only (e.g. "Sample Law School A"). Delete test records after browser testing.
- Claude does **not** type passwords into the browser, because Supabase Auth is a non-local host. The user signs in themselves in the browser pane, and Claude then drives the signed-in UI.
- Creating test accounts in Supabase was explicitly approved once (two `@example.com` users).
- Don't claim tests passed unless they ran. Report bugs found and fixed.
- The footer text must be exactly **`Made for MIS 325.`** on every page (shared layout plus `global-error.tsx`; enforced by `tests/footer.test.tsx`).

---

## 5. Architecture decisions (and why)

| Decision | Why |
|---|---|
| Two Vercel projects (`frontend/`, `backend/`), not Vercel Services | Services is beta. All API routes are under `/api` so switching later only needs a `vercel.json`. |
| Frontend calls FastAPI directly with `Authorization: Bearer` | One login system. CORS restricted by `ALLOWED_ORIGINS`; no cookies are sent to the API (`allow_credentials=False`). |
| FastAPI creates a **new Supabase client per request** with publishable key + user token | RLS applies to every query; no shared auth state; the secret key is never needed. |
| Composite FKs `(parent_id, user_id)` | A user cannot attach an offer or costs to another user's school, even with a guessed UUID. |
| Money = `NUMERIC(12,2)`, nullable | `NULL` = unknown and `0` = confirmed $0 (spec requirement). |
| `admission_status`, offer date and deposit deadline on **schools**, not offers | The Add School form collects them; scholarship data stays on `offers`. |
| Another user's record returns **404**, not 403 | RLS makes it invisible, and 404 doesn't reveal that it exists. |
| Data fetching in Client Components via `lib/api/*` | The browser holds the access token; Server Components only gate access (`requireUser()`). |
| Known limitation: access tokens stay valid until expiry (≤1h) after sign-out | FastAPI verifies locally for speed. Documented in the README. |

---

## 6. Phase details

### Phase 1 — Setup
- Monorepo: `frontend/` (create-next-app, Tailwind 4, App Router, no `src/`), `backend/` (FastAPI, `app/main.py` entry, which Vercel detects).
- `SiteHeader`, `SiteFooter` (`FOOTER_TEXT` constant), homepage with an example comparison (fictional: A $150k vs B $165k).
- `not-found.tsx`, `error.tsx`, `global-error.tsx` (renders its own footer).
- `GET /api/health` and `/health`; homepage `ApiStatus` card shows online/offline with a retry.
- Fixed a mobile overflow: a grid child needed `min-w-0`.

### Phase 2 — Auth and database
- Migration `supabase/migrations/20261206000001_initial_schema.sql`:
  - Tables `schools`, `offers` (unique per school), `annual_costs` (years 1–3, unique per offer).
  - RLS owner policies using `(select auth.uid())`; `anon` has no privileges; `updated_at` triggers; cascade deletes.
- Frontend:
  - Supabase clients in `lib/supabase/{client,server,proxy}.ts`; `proxy.ts` guards `/dashboard /schools /compare /scenarios /settings`.
  - Register (password rules: 8+ characters, upper, lower, digit) and login (generic "Incorrect email or password.").
  - `safeNextPath` prevents open redirects; `SignOutButton`; `/settings`.
- Backend: `security/auth.py` (PyJWT + PyJWKClient, ES256/RS256 only, aud `authenticated`, issuer check, role check); `services/supabase_service.py` (`get_user_db`); `GET /api/me`.
- Tests: 15 forged/expired/tampered token tests; 16 live tests (immediate session on sign-up, RLS isolation, composite FK, constraints, cascade, sign-out revokes refresh).
- The user verified login, refresh and logout in the browser.

### Phase 3 — School management
- Backend:
  - `models/schools.py`: `extra="forbid"`; blanks → None; the website gets `https://`; name and status can't be nulled on PATCH.
  - `services/school_service.py`: CRUD + `dashboard_summary`.
  - `services/db_errors.py`: Postgres codes → safe HTTP codes.
  - `routers/schools.py`.
  - A custom 422 handler returns `{detail, errors: {field: msg}}`.
- Frontend:
  - `lib/api/schools.ts`, `lib/format.ts` (timezone-safe dates).
  - `DashboardView` (4 cards, deadlines, list, empty state), `SchoolForm` (add/edit, server field errors), `SchoolDetail`, `EditSchool`, `SchoolCard`, `StatusBadge`.
  - `ConfirmDeleteDialog` (native `<dialog>`), `Notice`.
  - `apiFetch` redirects to `/login?expired=1` on 401 and handles 204.
- The "Compare schools" button is hidden until Phase 6.
- Browser-verified: add → view → edit → delete, HTML escaping in notes, 404 page, mobile layout.

### Phase 3.5 — Law school directory
- **Data:** `supabase/data/law_school_directory.csv` holds 221 rows: 197 U.S. ABA-approved and 24 Canadian, including Quebec civil-law faculties and Ottawa's two sections. It is the source of truth; edit it, then regenerate the seed with `cd backend && .venv/bin/python -m scripts.build_directory_seed`. That script validates rows and writes `supabase/migrations/20261207000002_seed_law_school_directory.sql`. `tests/test_directory_data.py` fails if the SQL is out of date.
- **Sources:**
  - The U.S. list is from Wikipedia's ABA-accredited tables, because abaforlawstudents/ABA pages return 403 to automated fetches.
  - The Canadian list is from the Federation of Law Societies approved-programs PDF (Nov 2026) plus Wikipedia, for the civil-law faculties.
  - Colors are from university brand guides or Wikipedia infobox and college-color data.
  - **Color fix pass (2026-12-06, user-approved):** 21 rows were corrected.
    - 17 had been unverified: navy/teal defaults or third-party colors.
    - 2 were placeholders still marked verified: UNT Dallas `#0000FF` and New Brunswick `#FF0000`.
    - 2 were approximations: Thurgood Marshall and Capital.
    - The new colors come from each school's brand guide, its own site CSS, or its logo SVG; `source_url` records which.
    - All 221 rows are now `colors_verified=true`.
    - `tests/test_directory_data.py` now fails if a verified row uses the app's default colors or a pure placeholder color, or lacks a `source_url`.
- **Data decisions:**
  - Golden Gate is excluded (its ABA program is closing).
  - Penn State has one entry, "Penn State Dickinson Law".
  - Renames are confirmed: Mississippi Christian University School of Law (was Mississippi College) and the Henry N.R. Jackman Faculty of Law (U of T, Sept 2025). The old names are kept in `aliases`.
  - Some `short_name`s repeat across schools (UM, UT, UW), which is fine because each badge has different colors.
- **DB:** `law_school_directory` gives SELECT only to `authenticated` and nothing to anon. `schools.directory_school_id` (FK, `on delete set null`) and `schools.country` were added. The user ran both SQL files on 2026-12-06; counts are verified as US 197 and CA 24.
- **Backend:**
  - `GET /api/directory?q=&country=` matches every word against the accent-free `search_text` with `ilike`, max 25 results, sorted by name.
  - `GET /api/directory/{id}`.
  - School create/update validates `directory_school_id` (422 if unknown) and re-reads the row, so responses embed `directory` (short_name and colors) through a PostgREST FK embed.
- **Frontend:**
  - `DirectoryCombobox` follows the ARIA 1.2 combobox pattern: 200 ms debounce, AbortController, U.S./Canada filter, and a final "My school isn't listed" option.
  - `SchoolBadge` shows the monogram with black or white text picked by a WCAG contrast check, in `lib/badge.ts`.
  - `SchoolForm`: new schools start in search mode. Picking a school fills name, city, state/province code and website, then focuses the name field. "Change" and "Unlink" are available, and fields stay editable.
  - Badges also appear on the dashboard cards and the detail page. Unlinked schools get a navy/teal badge with derived initials.
- **Logos:** the badge is a monogram, not a logo, because logos are trademarks and the repo is public. This was the user's choice.
- **Browser-verified:**
  - "texas" search showing badges; keyboard pick filling the form; saved school shows its badge on the detail page and dashboard.
  - Edit page shows the linked school; manual path with focus going to the name field.
  - "montreal" with the Canada filter finds Montréal schools; no horizontal scroll at 375 px.
  - The test school was deleted afterwards.

---

## 7. Next up: Phase 4 checklist (from PROJECT_SPEC §12–13)
- [ ] Offer form: scholarship type (Guaranteed / Conditional / Other or Unknown), renewal conditions, min GPA, duration, deposit amount, notes.
- [ ] Annual costs form for Years 1–3 (tuition, fees, housing, food, transportation, health insurance, other, scholarship, grants, personal contribution), with "Copy Year 1 to Years 2 and 3".
- [ ] `GET/PUT /api/schools/{id}/offer` and `GET/PUT /api/schools/{id}/costs` (upsert; validate non-negative; keep NULL distinct from 0).
- [ ] Show saved values on the school detail page; edit flow; persistence after logout.
- [ ] Update the dashboard's "conditional scholarships" and "offers" counts (already wired to the `offers` table).

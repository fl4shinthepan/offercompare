# OfferCompare — Development Handoff

A running record of what has been built, why, and how to pick the work back up.
**Read this first**, then `README.md` (setup, architecture, API) and `PROJECT_SPEC.md` (requirements).
Update this file at the end of every phase, in the same commit as the phase.

_Last updated: 2026-12-07 (Phase 9 done: all phases complete and live)_

---

## 1. Status at a glance

| Phase | Scope | Status | Commit |
|---|---|---|---|
| 1 | Setup, homepage, header/footer, FastAPI health check | ✅ Done | `1905d0d` |
| 2 | Supabase schema + RLS, email/password auth, token verification | ✅ Done | `786f656` |
| 3 | Law school CRUD, dashboard, delete dialog | ✅ Done | `389efa1` |
| 3.5 | Law school directory (ABA + Canada) with autofill and color badges | ✅ Done | see git log |
| 4 | Financial offer entry (scholarships, 3 years of costs) | ✅ Done | see git log |
| 4.5 | Published cost-of-attendance prefill + "what counts" checkboxes | ✅ Done | see git log |
| 5 | Python financial calculations (`Decimal`) | ✅ Done | see git log |
| 6 | Side-by-side comparison (2–4 schools) | ✅ Done | see git log |
| 7 | Scholarship scenarios (A–D) | ✅ Done | see git log |
| 8 | Testing and refinement | ✅ Done | see git log |
| 9 | Vercel deployment (two projects) | ✅ Done | see git log |

- **Live app:** https://offercompare-gray.vercel.app (Vercel project `offercompare`)
- **Live API:** https://offercompare-api.vercel.app (Vercel project `offercompare-api`)
- **Repo:** https://github.com/fl4shinthepan/offercompare (public, branch `main`; every push redeploys both projects)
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
| Backend unit tests | `cd backend && .venv/bin/pytest -q` | 177 passed |
| Live Supabase tests | `cd backend && RUN_LIVE_TESTS=1 .venv/bin/pytest tests/integration -q` | 23 passed |
| Frontend tests | `cd frontend && npm test` | 32 passed |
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
- The "Compare schools" button on the dashboard appears once there are 2+ schools (Phase 6).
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

### Phase 4 — Financial offer entry
- **No new migration.** The Phase 2 `offers` and `annual_costs` tables already had every field and constraint needed.
- **Backend**
  - `models/offers.py`: `parse_money()` turns `"$60,000"`, `75000` or `"0.1"` into a `Decimal` quantized to cents. Blank → `None` (unknown), never 0. It rejects negatives, >2 decimals, NaN/Infinity, booleans, and values over NUMERIC(12,2). `parse_gpa()` accepts 0–4.33. Both have friendly messages.
  - `OfferInput` (PUT replaces the whole offer; `extra="forbid"`); duration accepts `"2"` from a `<select>`. `CostsInput` must hold exactly Years 1, 2 and 3.
  - `services/offer_service.py`: every call first runs `get_school()` (404 if not the user's). `upsert(on_conflict="school_id")` for the offer; one `upsert(on_conflict="offer_id,academic_year")` for all 3 years, so they save atomically. PUT costs before any offer → **409** "Save the scholarship details first."
  - GET offer returns `null` (not 404) when none exists. GET costs always returns 3 years plus `saved`.
  - Money goes out as JSON strings (`"60000.00"`). Postgres returns numbers as JSON floats; `Decimal(str(x))` keeps them exact up to 12 digits.
  - The 422 error keys for nested costs look like `years.1.housing`; the frontend maps them to cell ids like `y2-housing`.
- **Frontend**
  - `/schools/[schoolId]/offer` → `OfferEditor`: radio cards for scholarship type, renewal conditions, GPA, duration, deposit, notes; a Year 1–3 cost table grouped Expenses / Gift aid / Your contribution; "Copy Year 1 to Years 2 and 3".
  - Save sends PUT offer, then PUT costs. If the costs fail, the banner says the scholarship details were saved but the costs weren't. Focus moves to the first invalid field.
  - Money inputs are `type="text" inputMode="decimal"` (so commas and cents work). The text is sent as typed; Python validates it.
  - On phones (<640 px) each cost label sits on its own row above its three inputs. The row-header `<th>` stays in place at zero width with `sr-only` text. **Don't use `hidden` on it**: that shifts the cells left. Inputs are 16 px on phones to stop iOS zooming on focus.
  - `OfferSummary` on the school page: an empty state with "Add offer and costs", or the offer details plus a read-only Year 1–3 table. "—" means unknown and "$0" means a confirmed zero. `lib/format.ts` `formatMoney()` formats the string without converting to a JS number.
  - Dashboard: the offers and conditional counts already worked. The net-cost card hint now reads "Shown once net costs are calculated".
- **Browser-verified (desktop and 375 px):**
  - Added a fictional school and entered demo School A (tuition $60,000, other $20,000, scholarship $30,000, grants $0), using Copy Year 1.
  - A −50 housing value was rejected next to the cell with focus moved to it; clearing it saved.
  - The detail page shows the values; reopening the form reloads them; dashboard counts updated.
  - **Bug found and fixed:** on phones the 65 px cells showed "60000" as "6000".
  - Deleting the school cascaded (counts back to 0).
- **Not verified by Claude:** persistence across sign-out and sign-in in the browser, because Claude doesn't type passwords. The live test proves the data is stored server-side under fresh logins.

---

### Phase 4.5 — Published cost-of-attendance prefill and "what counts"
- **Data:** `supabase/data/law_school_costs.csv` has 326 rows and covers all 221 directory schools. The Ole Miss figures came from a screenshot the user supplied of the university's cost calculator, because the site wouldn't load for Claude. Rules:
  - Year 2026-27. The off-campus budget is used where there's a choice. Canadian figures are in CAD.
  - `build_costs_seed.py` validates the CSV and generates `20261208000002_seed_law_school_costs.sql`. A pytest fails if the seed is stale.
  - Per-credit schools (Interamerican, UIC, North Dakota, Pontifical, Jacksonville, Montréal) get rate × 30 credits. Their notes start "Estimated from per-credit pricing…".
  - Rows from pages that state no year: Vermont, Pontifical, FIU, FAMU and South Dakota. Their notes start "Year not stated…; confirmed current for 2026-27 by manual review". The user reviewed and approved them on 2026-12-07.
  - Catholic (Columbus School of Law): tuition and fees are 2026-27, but living costs come from the law school's 2027-28 budget, and the note says so.
  - Notes are shown to users in the panel, so keep them plain and ≤ 500 characters.
- **Backend:**
  - `GET /api/schools/{id}/published-costs` (`offer_service.get_published_costs`).
  - `offers.cost_scope` (`CostScope` enum). `counted_expenses(scope)` returns the expense fields that count, for Phase 5.
- **Frontend:**
  - `PublishedCostsPanel` in `OfferEditor`: a tuition-rate picker, a fill button and a source link. It prefills only while `costs.saved` is false.
  - The "What counts for this school (optional)" fieldset has two mutually exclusive checkboxes. Excluded rows are greyed and marked "(not counted)" in the editor and in `OfferSummary`. Their values are kept.
  - `lib/cost-scope.ts` `isExcluded()` mirrors the backend grouping. Health insurance counts as a living cost.
- **SQL:** the user ran `20261208000001`, `20261208000002` and `20261209000001`. If `law_school_costs.csv` changes, re-run the regenerated `20261208000002` seed; it is safe to re-run.
- **Browser-verified (desktop and 375 px):**
  - Michigan opened prefilled with out-of-state rates; switching to in-state refilled the tuition.
  - The two checkboxes are exclusive, and the excluded rows grey out.
  - Saved with "living costs only": the school page strikes through tuition and fees.
  - Reopening kept the scope and the saved values, and did not re-prefill.
  - The test school was deleted afterwards.

---

### Phase 5 — Financial calculations
- **`backend/app/services/calculations.py`** holds pure functions on `Decimal`:
  - `calculate_annual_expenses(year, scope)`, `calculate_gift_aid`, `calculate_annual_net_cost`, `calculate_annual_funding_gap`, `calculate_year` and `calculate_three_year_totals`.
  - They accept `YearCosts` or a dict, and reject floats, bools, strings, negatives and NaN.
- **Missing values:** each result is an `Amount(value, missing)`.
  - `value` sums only the entered inputs. `missing` lists `MissingValue(academic_year, field)`, and `complete` is true when nothing is missing.
  - A confirmed 0 is not missing. Lines excluded by `cost_scope` are neither counted nor reported missing.
  - Net cost carries forward the blanks of both expenses and aid. The funding gap adds the contribution's blank, so its list covers everything.
- **Three-year figures** are the sum of the yearly ones (spec §9), never the net of the sums.
- **API:**
  - `GET /api/schools/{id}/summary` (`summary_service.get_summary`, models in `models/summary.py`). Money goes out as `"150000.00"`. `currency` comes from the school's country (CA → CAD). It includes the disclaimer text.
  - `/api/dashboard` adds `lowest_three_year_net_cost` plus the school's id and name. Only complete U.S. schools are eligible. It costs 2 extra queries (offers, annual_costs), not one per school.
- **Frontend:**
  - `components/offers/CostTotals.tsx` shows the "Calculated totals" table on the school page: 4 rows × Year 1–3 + 3 years.
  - Incomplete cells get an amber `*`, and a notice lists the blanks via `lib/missing.ts` `describeMissing()` (display only). The disclaimer sits below.
  - The dashboard card shows the amount and the school name.
  - No formulas are in TypeScript.
- **Tests:** `tests/test_calculations.py` (26 tests) covers demo Schools A ($150k) and B ($165k), zero and full-tuition scholarships, the floor at 0, per-year summing, exact decimals, missing values, both scopes, invalid inputs, the endpoint (owner-only, 404/422/401, CAD) and the dashboard's lowest. The live test checks `/summary` and that user B gets 404.
- **Browser-verified (desktop and 375 px):**
  - Fictional Sample Law School A showed $80k / $50k per year and $150k over 3 years.
  - With health insurance and grants blank, every figure was starred and the notice named the blanks. After entering 0, the totals were complete.
  - The dashboard showed "$150,000 · Sample Law School A".
  - Fixed: the totals table's columns ran together at 375 px.
  - The test school was deleted afterwards.

---

### Phase 6 — Side-by-side comparison
- **Backend**
  - `POST /api/comparisons` (`routers/comparisons.py`, `services/comparison_service.py`, `models/comparison.py`).
  - `ComparisonInput` requires 2–4 unique UUIDs and uses `extra="forbid"`.
  - Each school is loaded with `get_school` under the user's token, so another user's ID returns 404. The offer and costs come from `offer_service.find_offer` / `read_costs`, which were made public for this. That is 3 queries per school.
  - It reuses `calculate_three_year_totals`, plus a new `calculate_tuition_and_fees()` for display, which ignores scope.
- **Ranking (`_rank`)** highlights the lowest 3-year net cost, with ties all highlighted, only when:
  - every school has costs saved,
  - every net cost is complete, and
  - all the schools share one currency.
  Otherwise `lowest_net_cost_school_ids` is empty and `ranking_note` explains why, naming the schools.
- **Frontend**
  - `/compare` (`components/compare/CompareView.tsx`) shows a checkbox picker of the user's schools, at most 4; the rest are disabled once 4 are chosen.
  - The selection is local state, mirrored into `?ids=` so a comparison can be bookmarked. Only the user's own IDs are kept.
  - `ComparisonResults.tsx` renders a table with one column per school on ≥640 px and one card per school on phones. Both share one `ROWS` definition.
  - The lowest school gets a teal column/card and a "Lowest net cost" pill. Incomplete figures are starred, a ranking note appears when needed, and the disclaimer is shown.
  - The dashboard shows a "Compare schools" button when there are 2+ schools.
- **Tests:** `tests/test_comparisons.py` (9 tests) covers demo A vs B (A highlighted), ties, blank amounts, no costs, mixed currencies, scholarship terms and scope, count/duplicate/bad-ID limits, 404 and 401. The live test compares A and B ($150k vs $165k) and checks that user B gets 404.
- **Browser-verified (desktop and 375 px)**
  - Fictional Schools A and B: A ($150,000) was highlighted and B was $165,000.
  - Adding School C with no costs showed the note "Sample Law School C has no costs saved yet" and nothing was highlighted.
  - The phone cards don't scroll sideways, and the bookmarked `?ids=` URL restored the selection.
  - **Bug found and fixed:** two quick checkbox clicks lost the first one, because the selection was read back from the URL before it updated. It is now local state.
  - The test schools were deleted afterwards.
- Dev-server pages take 8–16 s to appear because of on-demand compiling. The API calls themselves take under 0.5 s.

---

### Phase 7 — Scholarship scenarios
- **Backend**
  - `services/scenarios.py` holds pure functions. `apply_scenario()` returns revised *copies* of the three years and changes only the Year 2–3 scholarship:
    - B (`lost_after_year_1`) sets them to $0.
    - C (`reduced_50`) halves them, rounded to cents half-up; a blank stays blank.
    - D (`custom`) uses the two amounts given.
  - `percent_change()` returns a value to 0.1%, or `None` when the original is $0 or either figure is incomplete.
  - `run_scenario()` reuses `calculate_three_year_totals`, so blanks are handled exactly as in Phase 5.
  - `POST /api/scenarios/calculate` (`routers/scenarios.py`, `services/scenario_service.py`, `models/scenarios.py`). `ScenarioInput` uses `extra="forbid"`; custom amounts are required for D and rejected otherwise.
  - The school is loaded with `get_school` under the user's token (404 otherwise); no saved costs → 409. Nothing is written to the database.
  - Every result carries a `hypothetical_note` ("Hypothetical scenario, not a prediction…") and the usual disclaimer.
- **Frontend**
  - `/scenarios` (`components/scenarios/ScenariosView.tsx`) has a school picker synced to `?school=`.
  - It shows A (original), calculates B and C automatically, and has a D form for custom Year 2 and Year 3 amounts with field errors.
  - Each card shows the revised 3-year net cost, the difference (amber when worse, teal when cheaper), the percent, and a year table with the original scholarship struck through.
  - `formatMoneyChange()` in `lib/format.ts` formats signed differences.
  - Links: "Try scenarios →" under the school's totals, and a "Scholarship scenarios" button on the dashboard.
- **Tests:** `tests/test_scenarios.py` (15 tests) covers demo School A for every scenario (A $150k; B $210k, +$60,000, +40.0%; C $180k; D), half-cent rounding, the input left unmodified, validation 422s, 409, 404 and 401, and incomplete inputs giving a null percent. The live test runs scenario B, checks the saved offer is unchanged, and that user B gets 404.
- **Browser-verified (desktop and 375 px)**
  - Fictional School A showed A $150,000, B $210,000 (+$60,000, +40.0%), C $180,000 (+$30,000, +20.0%), and D with $40,000 / $35,000 gave $135,000 (−$15,000, −10.0%).
  - A negative custom amount showed "Amounts can't be negative." next to the box.
  - The school page still showed the original $30,000 scholarship and $150,000 net cost afterwards.
  - No sideways scrolling on the phone layout. The test school was deleted afterwards.

---

### Phase 8 — Testing and refinement
- **Test audit against PROJECT_SPEC §13:** every listed backend area already had tests. Added:
  - `test_editing_the_offer_recalculates_everywhere`: an edit flows through to the summary, the comparison ranking and the scenarios.
  - `test_endpoint_respects_cost_scope_and_currency`: scenarios on a CAD, tuition-only school.
  - `test_wildcard_origin_is_never_accepted`.
- **Security review**
  - No secrets in any tracked file or in git history; only the two `.env.example` files are tracked.
  - No service-role or secret key used anywhere. RLS is enabled on all five tables.
  - `config._allowed_origins()` now always drops `"*"` from `ALLOWED_ORIGINS`, so a misconfigured deployment can't open CORS to every site.
  - `next.config.ts` sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and a `Permissions-Policy` on every page. There is no CSP yet; it's listed under future improvements.
  - Checked by hand: `?next=` is protected from open redirects by `safeNextPath`, which has tests.
- **Refinements**
  - The custom (D) scenario result no longer repeats its heading: `ScenarioCard` takes `nested`. The result area is `aria-live`.
  - The homepage hero shows "Go to your dashboard" to signed-in users (`HeroActions`, streamed in `<Suspense>`).
  - A "Skip to content" link (visible on focus) jumps to `<main id="main">`.
- **§14 demo run in the browser** through the real forms: A $150,000, B $165,000, A highlighted, scenario B $210,000 (+$60,000), and an edit to A's scholarship recalculated to $210,000, flipping the highlight to B. The footer was present on all 12 routes; signed-out visitors were redirected from every protected route. The phone layout was fine. The test schools were deleted.
- **Left for the user:** log out and back in to confirm persistence, and an expired-session check by hand (see the README manual checklist).

---

### Phase 9 — Vercel deployment
- **No code changes were needed.** Vercel auto-detected FastAPI from `backend/app/main.py` and `requirements.txt` (Python 3.14 from `.python-version`), and Next.js in `frontend`. The backend was checked beforehand by loading it in a clean virtualenv with only `requirements.txt`.
- **Two Vercel projects** (Hobby, team "fl4shinthepan's projects"), both importing `fl4shinthepan/offercompare` from `main`:
  - `offercompare-api`, Root Directory `backend`, preset FastAPI, at https://offercompare-api.vercel.app.
  - `offercompare`, Root Directory `frontend`, preset Next.js, at https://offercompare-gray.vercel.app. Vercel added `-gray` because `offercompare.vercel.app` belongs to someone else.
  - Vercel's import screen suggested a single multi-service ("Services") project with a `vercel.json`. It was not used; that feature is in beta (see README → Deployment).
- **Environment variables** are listed in README → Deployment. The user pasted the Supabase URL and publishable key into Vercel themselves.
  - `ALLOWED_ORIGINS` (Production only) = the live app URL, saved as a non-secret "Config" variable.
  - Changing it needs a redeploy (Vercel shows a Redeploy button after saving).
- **Supabase:** the user set Authentication → URL Configuration → Site URL to the live app and added it to Redirect URLs. Email confirmation is still OFF.
- **Verified in production (2026-12-07)**
  - `/api/health` returns ok. Requests with no token or a bad token get 401 (not 503, so the Supabase variables are set).
  - CORS allows only the live app. An unknown origin and `localhost` get no CORS header.
  - Security headers are present on the site.
  - Signed in as the user and ran the §14 demo through the live forms: A $150,000 / B $165,000, A highlighted; scenarios A $150,000, B $210,000, C $180,000.
  - The footer was on all 12 routes (login/register checked signed out). All 5 protected routes redirect when signed out.
  - The test schools were deleted afterwards.
- **Still for the user:** log out and back in on the live site to confirm persistence (README manual checklist).

---

## 7. After the MVP
- All nine phases in PROJECT_SPEC §15 are done. Remaining manual checks are in the README's manual test checklist.
- Ideas (not approved, so not built): README → Future improvements. Anything in PROJECT_SPEC §16 (AI, LSAC/university APIs, scraping, loans, PDF parsing, email, payments) still needs explicit approval first.
- To change production: push to `main` (both projects redeploy). Change env vars in Vercel, then redeploy that project.

-- =====================================================================
-- OfferCompare — initial schema
-- Run once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
--
-- Design notes
--   * Every private table has a user_id column and Row Level Security (RLS)
--     so each signed-in user can only see and change their own rows.
--   * Child tables reference their parent with a COMPOSITE foreign key
--     (parent_id, user_id). That makes it impossible to attach your offer
--     to someone else's school, even if you guess its UUID.
--   * Money columns are NUMERIC(12,2) (exact decimals, never floats).
--   * Money columns allow NULL on purpose: NULL means "unknown / not entered
--     yet", while 0 means "confirmed $0". The Python backend treats them
--     differently.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Shared trigger: keep updated_at current on every UPDATE
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Table 1: schools — one row per law school a user is tracking
-- ---------------------------------------------------------------------
create table public.schools (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 200),
  city                text check (char_length(city) <= 100),
  state               text check (char_length(state) <= 100),
  website_url         text check (website_url is null or website_url ~* '^https?://'),
  admission_status    text not null default 'Planning to Apply'
                        check (admission_status in (
                          'Planning to Apply', 'Applied', 'Under Review', 'Accepted',
                          'Waitlisted', 'Rejected', 'Withdrawn')),
  offer_received_date date,
  deposit_deadline    date,
  notes               text check (char_length(notes) <= 5000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Lets child tables reference (id, user_id) together.
  unique (id, user_id)
);

create index schools_user_id_idx on public.schools (user_id);

create trigger schools_set_updated_at
  before update on public.schools
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Table 2: offers — the current financial offer for a school (one per school)
-- ---------------------------------------------------------------------
create table public.offers (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid()
                           references auth.users (id) on delete cascade,
  school_id              uuid not null,
  scholarship_type       text not null default 'Other or Unknown'
                           check (scholarship_type in ('Guaranteed', 'Conditional', 'Other or Unknown')),
  scholarship_conditions text check (char_length(scholarship_conditions) <= 2000),
  minimum_renewal_gpa    numeric(3,2) check (minimum_renewal_gpa between 0 and 4.33),
  scholarship_duration_years smallint check (scholarship_duration_years between 1 and 3),
  deposit_amount         numeric(12,2) check (deposit_amount >= 0),
  notes                  text check (char_length(notes) <= 5000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (school_id),            -- MVP: one current offer per school
  unique (id, user_id),
  -- Composite FK: the school must belong to the same user.
  foreign key (school_id, user_id)
    references public.schools (id, user_id) on delete cascade
);

create index offers_user_id_idx on public.offers (user_id);

create trigger offers_set_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Table 3: annual_costs — Year 1, 2 and 3 figures for an offer
-- ---------------------------------------------------------------------
create table public.annual_costs (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid()
                          references auth.users (id) on delete cascade,
  offer_id              uuid not null,
  academic_year         smallint not null check (academic_year between 1 and 3),
  tuition               numeric(12,2) check (tuition >= 0),
  mandatory_fees        numeric(12,2) check (mandatory_fees >= 0),
  housing               numeric(12,2) check (housing >= 0),
  food                  numeric(12,2) check (food >= 0),
  transportation        numeric(12,2) check (transportation >= 0),
  health_insurance      numeric(12,2) check (health_insurance >= 0),
  other_expenses        numeric(12,2) check (other_expenses >= 0),
  scholarship_amount    numeric(12,2) check (scholarship_amount >= 0),
  additional_grants     numeric(12,2) check (additional_grants >= 0),
  personal_contribution numeric(12,2) check (personal_contribution >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (offer_id, academic_year),   -- no duplicate Year 1/2/3 rows
  foreign key (offer_id, user_id)
    references public.offers (id, user_id) on delete cascade
);

create index annual_costs_user_id_idx on public.annual_costs (user_id);

create trigger annual_costs_set_updated_at
  before update on public.annual_costs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Privileges: only signed-in users may touch these tables; anonymous
-- visitors get nothing. RLS (below) then narrows access to own rows.
-- ---------------------------------------------------------------------
revoke all on public.schools, public.offers, public.annual_costs from anon;
grant select, insert, update, delete
  on public.schools, public.offers, public.annual_costs to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- (select auth.uid()) is wrapped in a sub-select so Postgres evaluates it
-- once per query instead of once per row (Supabase performance advice).
-- ---------------------------------------------------------------------
alter table public.schools      enable row level security;
alter table public.offers       enable row level security;
alter table public.annual_costs enable row level security;

-- schools
create policy "Users can view their own schools"
  on public.schools for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own schools"
  on public.schools for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own schools"
  on public.schools for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own schools"
  on public.schools for delete to authenticated
  using ((select auth.uid()) = user_id);

-- offers
create policy "Users can view their own offers"
  on public.offers for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own offers"
  on public.offers for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own offers"
  on public.offers for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own offers"
  on public.offers for delete to authenticated
  using ((select auth.uid()) = user_id);

-- annual_costs
create policy "Users can view their own annual costs"
  on public.annual_costs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own annual costs"
  on public.annual_costs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own annual costs"
  on public.annual_costs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own annual costs"
  on public.annual_costs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =====================================================================
-- OfferCompare — published cost of attendance (COA) per directory school
-- Run in the Supabase SQL Editor AFTER the two law_school_directory files,
-- then run 20261208000002_seed_law_school_costs.sql to load the data.
--
-- Shared REFERENCE data, like law_school_directory: each school's own
-- published one-year cost of attendance, used to PREFILL the cost form.
-- Users read it but never change it; what they save goes to their own
-- annual_costs rows. Amounts are in the row's currency (USD or CAD).
--
-- One row per school per tuition category:
--   U.S.:   all (single rate) | resident | nonresident
--   Canada: domestic | international | quebec | canadian (Quebec schools)
-- =====================================================================

create table public.law_school_costs (
  id                   uuid primary key default gen_random_uuid(),
  directory_school_id  uuid not null
                         references public.law_school_directory (id) on delete cascade,
  tuition_category     text not null check (tuition_category in (
                         'all', 'resident', 'nonresident',
                         'domestic', 'international', 'quebec', 'canadian')),
  coa_year             text not null check (coa_year ~ '^[0-9]{4}-[0-9]{2}$'),  -- e.g. 2026-27
  currency             text not null check (currency in ('USD', 'CAD')),
  tuition              numeric(12,2) check (tuition >= 0),
  mandatory_fees       numeric(12,2) check (mandatory_fees >= 0),
  housing              numeric(12,2) check (housing >= 0),
  food                 numeric(12,2) check (food >= 0),
  transportation       numeric(12,2) check (transportation >= 0),
  health_insurance     numeric(12,2) check (health_insurance >= 0),
  other_expenses       numeric(12,2) check (other_expenses >= 0),
  source_url           text not null check (source_url ~ '^https?://'),
  notes                text check (char_length(notes) <= 500),
  updated_at           timestamptz not null default now(),
  unique (directory_school_id, tuition_category)
);

create trigger law_school_costs_set_updated_at
  before update on public.law_school_costs
  for each row execute function public.set_updated_at();

-- Read-only for signed-in users; nothing for anonymous visitors.
revoke all on public.law_school_costs from anon, authenticated;
grant select on public.law_school_costs to authenticated;

alter table public.law_school_costs enable row level security;

create policy "Signed-in users can read published costs"
  on public.law_school_costs for select to authenticated
  using (true);

-- =====================================================================
-- OfferCompare — law school directory
-- Run in the Supabase SQL Editor AFTER 20261206000001_initial_schema.sql,
-- then run 20261207000002_seed_law_school_directory.sql to load the data.
--
-- law_school_directory is shared REFERENCE data (the same for every user):
-- ABA-approved U.S. law schools and Canadian law faculties. Signed-in
-- users can read it but never change it. Each user's own `schools` rows
-- can optionally link to a directory entry.
-- =====================================================================

create table public.law_school_directory (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 200),
  short_name       text not null check (char_length(short_name) between 1 and 6),  -- badge text, e.g. "HLS"
  university       text check (char_length(university) <= 200),
  city             text not null check (char_length(city) <= 100),
  region           text not null check (region ~ '^[A-Z]{2}$'),                    -- state / province code
  country          text not null check (country in ('US', 'CA')),
  website_url      text check (website_url is null or website_url ~ '^https://'),
  primary_color    text not null check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color  text not null check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  colors_verified  boolean not null default false,
  -- Lower-case, accent-free text used for searching ("montreal" finds "Montréal").
  search_text      text not null,
  source_url       text,
  updated_at       timestamptz not null default now(),
  unique (name, country)
);

create index law_school_directory_country_name_idx on public.law_school_directory (country, name);

create trigger law_school_directory_set_updated_at
  before update on public.law_school_directory
  for each row execute function public.set_updated_at();

-- Read-only for signed-in users; nothing for anonymous visitors.
revoke all on public.law_school_directory from anon, authenticated;
grant select on public.law_school_directory to authenticated;

alter table public.law_school_directory enable row level security;

create policy "Signed-in users can read the directory"
  on public.law_school_directory for select to authenticated
  using (true);

-- ---------------------------------------------------------------------
-- Link a user's school to a directory entry (optional — manual entries
-- for unlisted schools keep directory_school_id = null).
-- ---------------------------------------------------------------------
alter table public.schools
  add column directory_school_id uuid
    references public.law_school_directory (id) on delete set null,
  add column country text check (country in ('US', 'CA'));

create index schools_directory_school_id_idx on public.schools (directory_school_id);

-- Which expense lines count toward a school's totals.
--   'all'           every expense line (default)
--   'tuition_only'  only tuition + mandatory fees (living costs are paid another way,
--                   e.g. the student lives with family)
--   'living_only'   only living costs (tuition + fees are covered, e.g. by an employer)
-- Excluded amounts are kept, not deleted, so switching back restores them.
-- Existing RLS policies on public.offers already cover this column.
alter table public.offers
  add column if not exists cost_scope text not null default 'all'
    check (cost_scope in ('all', 'tuition_only', 'living_only'));

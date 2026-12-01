-- A recitation can list the exact parts, with holes. Null keeps the old inclusive range.
-- Not applied on the hosted project from this change. The demo applies it when it next boots.

create or replace function public.parts_within_range(parts int[], lo int, hi int)
returns boolean
language sql
immutable
set search_path = public
as $$
  select parts is null
    or (
      lo is not null
      and hi is not null
      and cardinality(parts) between 1 and 16
      and not exists (
        select 1 from unnest(parts) as part
        where part is null or part < lo or part > hi
      )
    );
$$;

revoke all on function public.parts_within_range(int[], int, int) from public;
grant execute on function public.parts_within_range(int[], int, int) to authenticated;

alter table public.quran_evaluations
  add column if not exists unit_parts int[];

comment on column public.quran_evaluations.unit_parts is
  'Absolute units actually recited. Null means every unit from unit_start to unit_end. A list may skip units inside that span.';

alter table public.quran_evaluations
  drop constraint if exists evaluation_parts_fit;

alter table public.quran_evaluations
  add constraint evaluation_parts_fit
  check (
    portion_mode is distinct from 'athman'
    or public.parts_within_range(unit_parts, unit_start, unit_end)
  );

insert into public.schema_meta (version) values ('20261110010000')
on conflict (version) do nothing;

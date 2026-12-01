-- A recitation can be verses inside one hizb: the hizb number and the verse span.
-- A fraction stays unit_denominator (4, 8 or 16) plus the absolute unit, which is the part number.
-- Not applied on the hosted project from this change. The demo applies it when it next boots.

alter table public.quran_evaluations
  drop constraint if exists quran_evaluations_portion_mode_check;

alter table public.quran_evaluations
  add constraint quran_evaluations_portion_mode_check
  check (portion_mode is null or portion_mode in ('athman', 'ayah', 'verse'));

alter table public.quran_evaluations
  drop constraint if exists evaluation_portion;

alter table public.quran_evaluations
  add constraint evaluation_portion check (
    (
      kind = 'exam'
      and portion_mode is null
      and unit_denominator is null
      and unit_start is null
      and unit_end is null
      and surah_start is null
      and ayah_start is null
      and surah_end is null
      and ayah_end is null
      and level_tier_id is not null
    )
    or (
      kind is distinct from 'exam'
      and level_tier_id is null
      and (
        (
          portion_mode = 'athman'
          and unit_denominator in (4, 8, 16)
          and unit_start between 1 and (60 * unit_denominator)
          and unit_end between unit_start and (60 * unit_denominator)
          and surah_start is null
          and ayah_start is null
          and surah_end is null
          and ayah_end is null
        )
        or (
          portion_mode = 'ayah'
          and unit_denominator is null
          and unit_start is null
          and unit_end is null
          and surah_start between 1 and 114
          and surah_end between 1 and 114
          and ayah_start >= 1
          and ayah_end >= 1
          and (surah_start, ayah_start) <= (surah_end, ayah_end)
        )
        or (
          portion_mode = 'verse'
          and unit_denominator is null
          and unit_parts is null
          and unit_start is not null
          and unit_end is not null
          and ayah_start is not null
          and ayah_end is not null
          and unit_start between 1 and 60
          and unit_end = unit_start
          and surah_start is null
          and surah_end is null
          and ayah_start between 1 and 400
          and ayah_end between ayah_start and 400
        )
      )
    )
  );

comment on column public.quran_evaluations.portion_mode is
  'athman: cut 4, 8 or 16 and the part number in unit_start. verse: one hizb (unit_start) from ayah_start to ayah_end. ayah: a surah range.';

insert into public.schema_meta (version) values ('20261118010000')
on conflict (version) do nothing;

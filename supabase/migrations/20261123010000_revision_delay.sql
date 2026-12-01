-- 1.2.3: how long a learned hizb stays "revised" (centre setting), and revision
-- portions of one half or one whole hizb. Quarters already fit unit_denominator 4.
-- Not applied on the hosted project from this change. The demo (PGlite) applies
-- it on the next boot, from this same file.

alter table public.center_config
  add column if not exists revision_delay_days integer not null default 30;

alter table public.center_config
  drop constraint if exists center_config_revision_delay_days_check;

alter table public.center_config
  add constraint center_config_revision_delay_days_check
  check (revision_delay_days >= 1);

comment on column public.center_config.revision_delay_days is
  'Days after which a learned hizb that was not revised again is due. Default 30 (one month). The director edits it in Configuration.';

-- Same shape as 20261118020000, plus denominators 1 (one hizb) and 2 (one half).
-- 8 and 16 stay valid so existing rows and home revisions still insert.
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
          and (
            unit_denominator in (4, 8, 16)
            or (kind = 'revision' and unit_denominator in (1, 2))
          )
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
          and ayah_start between 1 and 400
          and ayah_end between 1 and 400
          and (
            (surah_start is null and surah_end is null and ayah_end >= ayah_start)
            or (
              surah_start between 1 and 114
              and surah_end between 1 and 114
              and (surah_start, ayah_start) <= (surah_end, ayah_end)
            )
          )
        )
      )
    )
  );

comment on column public.quran_evaluations.portion_mode is
  'athman: cut 1, 2, 4, 8 or 16 and the part number in unit_start. 1 and 2 are revision portions (one hizb, one half). verse: one hizb (unit_start) from ayah_start to ayah_end, with surah_start and surah_end when the picker gave them. ayah: a surah range.';

insert into public.schema_meta (version) values ('20261123010000')
on conflict (version) do nothing;

-- 1.2.1: a centre with no named fees receives four examples the director can edit or delete.
-- Standard 100, Familial 75, Symbolique 50, Gratuit 0. Replayable. Not applied online.

create or replace function public.seed_default_fees()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.fee_tiers where establishment_id = new.id) then
    insert into public.fee_tiers (establishment_id, label_fr, label_ar, amount_mad, sort_order)
    values
      (new.id, 'Standard', 'عادي', 100, 1),
      (new.id, 'Familial', 'عائلي', 75, 2),
      (new.id, 'Symbolique', 'رمزي', 50, 3),
      (new.id, 'Gratuit', 'مجاني', 0, 4);
  end if;
  return new;
end;
$$;

revoke all on function public.seed_default_fees() from public, anon, authenticated;

drop trigger if exists establishments_default_fees on public.establishments;
create trigger establishments_default_fees
after insert on public.establishments
for each row execute function public.seed_default_fees();

insert into public.fee_tiers (establishment_id, label_fr, label_ar, amount_mad, sort_order)
select e.id, v.label_fr, v.label_ar, v.amount_mad, v.sort_order
from public.establishments e
cross join (
  values
    ('Standard', 'عادي', 100::numeric, 1),
    ('Familial', 'عائلي', 75::numeric, 2),
    ('Symbolique', 'رمزي', 50::numeric, 3),
    ('Gratuit', 'مجاني', 0::numeric, 4)
) as v(label_fr, label_ar, amount_mad, sort_order)
where not exists (select 1 from public.fee_tiers f where f.establishment_id = e.id);

insert into public.schema_meta (version) values ('20261115030000')
on conflict (version) do nothing;

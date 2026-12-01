-- Demo month for Cercle Al-Fajr. Idempotent: safe on every demo boot.
-- Dates are relative to current_date so they stay inside the default report window.
-- Not applied to a hosted project.

update public.learners
set pace_denominator = 8
where id = '40000000-0000-4000-8000-000000000001'
  and not exists (
    select 1 from public.quran_evaluations where id = 'd1000000-0000-4000-8000-000000000001'
  );

update public.learners
set pace_denominator = 16
where id = '40000000-0000-4000-8000-000000000002'
  and not exists (
    select 1 from public.quran_evaluations where id = 'd1000000-0000-4000-8000-000000000005'
  );

insert into public.class_sessions (id, establishment_id, group_id, session_date, teacher_id)
select v.id, '10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', current_date - v.days, '20000000-0000-4000-8000-000000000003'
from (values
  ('c1000000-0000-4000-8000-000000000001'::uuid, 20),
  ('c1000000-0000-4000-8000-000000000002'::uuid, 13),
  ('c1000000-0000-4000-8000-000000000003'::uuid, 6),
  ('c1000000-0000-4000-8000-000000000004'::uuid, 2)
) as v(id, days)
where not exists (
  select 1 from public.class_sessions s
  where s.id = v.id
     or (
       s.group_id = '50000000-0000-4000-8000-000000000001'
       and s.session_date = current_date - v.days
     )
);

insert into public.attendance_marks (establishment_id, session_id, learner_id, status)
select '10000000-0000-4000-8000-000000000001', s.id, v.learner_id, v.status::public.attendance_status
from (values
  ('40000000-0000-4000-8000-000000000001'::uuid, 20, 'present'),
  ('40000000-0000-4000-8000-000000000002'::uuid, 20, 'present'),
  ('40000000-0000-4000-8000-000000000001'::uuid, 13, 'present'),
  ('40000000-0000-4000-8000-000000000002'::uuid, 13, 'absent'),
  ('40000000-0000-4000-8000-000000000001'::uuid, 6, 'present'),
  ('40000000-0000-4000-8000-000000000002'::uuid, 6, 'present'),
  ('40000000-0000-4000-8000-000000000001'::uuid, 2, 'late'),
  ('40000000-0000-4000-8000-000000000002'::uuid, 2, 'present')
) as v(learner_id, days, status)
join public.class_sessions s
  on s.group_id = '50000000-0000-4000-8000-000000000001'
 and s.session_date = current_date - v.days
where not exists (
  select 1 from public.attendance_marks am
  where am.session_id = s.id and am.learner_id = v.learner_id
);

-- Omar left Cercle Al-Fajr for the adults circle. His recitations stay on the learner.
insert into public.learners (
  id, establishment_id, kind, full_name, full_name_ar, gender, birth_date, phone,
  enrollment_date, status, billing_mode, monthly_fee_mad
)
select
  '40000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000001',
  'adult',
  'Omar Cherkaoui',
  'عمر الشرقاوي',
  'male',
  '1992-04-04',
  '0600000303',
  '2026-09-01',
  'active',
  'individual',
  300
where not exists (
  select 1 from public.learners where id = '40000000-0000-4000-8000-000000000006'
);

insert into public.group_members (establishment_id, group_id, learner_id, joined_on, left_on)
select
  '10000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000006',
  '2026-09-01',
  current_date - 5
where not exists (
  select 1 from public.group_members
  where learner_id = '40000000-0000-4000-8000-000000000006'
    and group_id = '50000000-0000-4000-8000-000000000001'
);

insert into public.group_members (establishment_id, group_id, learner_id, joined_on)
select
  '10000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000003',
  '40000000-0000-4000-8000-000000000006',
  current_date - 5
where not exists (
  select 1 from public.group_members
  where learner_id = '40000000-0000-4000-8000-000000000006'
    and left_on is null
);

insert into public.quran_evaluations (
  id, learner_id, session_id, teacher_id, evaluated_on, kind,
  portion_mode, unit_denominator, unit_start, unit_end, grade_id
)
select
  v.id,
  v.learner_id,
  s.id,
  '20000000-0000-4000-8000-000000000003',
  s.session_date,
  v.kind,
  'athman',
  v.denominator,
  v.unit_start,
  v.unit_end,
  g.id
from (values
  ('d1000000-0000-4000-8000-000000000001'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, 20, 'new', 8::smallint, 1, 1, 5),
  ('d1000000-0000-4000-8000-000000000002'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, 13, 'new', 8::smallint, 2, 2, 4),
  ('d1000000-0000-4000-8000-000000000003'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, 6, 'revision', 8::smallint, 1, 1, 3),
  ('d1000000-0000-4000-8000-000000000004'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, 2, 'new', 8::smallint, 3, 3, 1),
  ('d1000000-0000-4000-8000-000000000005'::uuid, '40000000-0000-4000-8000-000000000002'::uuid, 20, 'new', 16::smallint, 1, 1, 4),
  ('d1000000-0000-4000-8000-000000000006'::uuid, '40000000-0000-4000-8000-000000000002'::uuid, 6, 'new', 16::smallint, 2, 2, 1),
  ('d1000000-0000-4000-8000-000000000007'::uuid, '40000000-0000-4000-8000-000000000002'::uuid, 2, 'new', 16::smallint, 2, 2, 2),
  ('d1000000-0000-4000-8000-000000000008'::uuid, '40000000-0000-4000-8000-000000000006'::uuid, 20, 'new', 8::smallint, 1, 1, 5),
  ('d1000000-0000-4000-8000-000000000009'::uuid, '40000000-0000-4000-8000-000000000006'::uuid, 13, 'new', 8::smallint, 2, 2, 4),
  ('d1000000-0000-4000-8000-000000000010'::uuid, '40000000-0000-4000-8000-000000000006'::uuid, 6, 'revision', 8::smallint, 1, 1, 3)
) as v(id, learner_id, days, kind, denominator, unit_start, unit_end, grade_value)
join public.class_sessions s
  on s.group_id = '50000000-0000-4000-8000-000000000001'
 and s.session_date = current_date - v.days
join public.evaluation_grades g
  on g.establishment_id = '10000000-0000-4000-8000-000000000001'
 and g.value = v.grade_value
where not exists (select 1 from public.quran_evaluations e where e.id = v.id)
  and not exists (
    select 1 from public.quran_evaluations e
    where e.session_id = s.id and e.learner_id = v.learner_id
  );

-- Demo seed only. Do not run this on the production project.
-- Plain SQL (no psql meta-commands) so it can be sent to the Supabase SQL API.
-- Each demo login gets a random password that is not stored in this file.
-- If this seed was already applied, delete the @demo.local accounts or change
-- their passwords before a client can sign in.
-- Hosted GoTrue sometimes rejects a direct insert into auth.users. If it does,
-- create the four users in Authentication, copy the fixed UUIDs below onto those
-- rows, and run only the public inserts (everything after the identities block).

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
)
select
  '00000000-0000-0000-0000-000000000000',
  id,
  'authenticated',
  'authenticated',
  email,
  extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
from (
  values
    ('20000000-0000-4000-8000-000000000001'::uuid, 'super@demo.local'),
    ('20000000-0000-4000-8000-000000000002'::uuid, 'admin@demo.local'),
    ('20000000-0000-4000-8000-000000000003'::uuid, 'teacher@demo.local'),
    ('20000000-0000-4000-8000-000000000004'::uuid, 'teacher2@demo.local')
) as demo(id, email);

insert into auth.identities (
  id,
  user_id,
  identity_data,
  provider,
  provider_id,
  last_sign_in_at,
  created_at,
  updated_at
)
select
  gen_random_uuid(),
  id,
  jsonb_build_object('sub', id::text, 'email', email),
  'email',
  id::text,
  now(),
  now(),
  now()
from auth.users
where email like '%@demo.local';

-- Fictional demo center. No real personal data.
-- Auth users with these ids must already exist (see seed.sql or the demo boot).

insert into public.establishments (id, name, name_ar, city, country, timezone, default_locale, currency)
values (
  '10000000-0000-4000-8000-000000000001',
  'Centre An-Nour',
  'مركز النور للتحفيظ',
  'Casablanca',
  'MA',
  'Africa/Casablanca',
  'ar',
  'MAD'
);

insert into public.profiles (id, establishment_id, role, full_name, full_name_ar, phone)
values
  ('20000000-0000-4000-8000-000000000001', null, 'super_admin', 'Amine Laraichi', 'أمين لعريشي', null),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'center_admin', 'Sara El Idrissi', 'سارة الإدريسي', '0600000101'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'teacher', 'Khalid Benmoussa', 'خالد بنموسى', '0600000102'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'teacher', 'Amina Benjelloun', 'أمينة بنجلون', '0600000103');

insert into public.guardians (id, establishment_id, full_name, full_name_ar, phone, monthly_fee_mad)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Hassan Benali', 'حسن بنعلي', '0600000201', 400),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Khadija El Alami', 'خديجة العلمي', '0600000202', null);

insert into public.learners (
  id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date, phone,
  starting_level, enrollment_date, status, billing_mode, monthly_fee_mad, guardian_consent, guardian_consent_at
) values
  (
    '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'child',
    '30000000-0000-4000-8000-000000000001', 'Youssef Benali', 'يوسف بنعلي', 'male', '2016-03-12', null,
    'الحزب 1', '2026-09-01', 'active', 'household', 0, true, '2026-09-01'
  ),
  (
    '40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'child',
    '30000000-0000-4000-8000-000000000001', 'Ahmed Benali', 'أحمد بنعلي', 'male', '2018-07-02', null,
    'الفاتحة', '2026-09-01', 'active', 'household', 0, true, '2026-09-01'
  ),
  (
    '40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'child',
    '30000000-0000-4000-8000-000000000002', 'Maryam El Alami', 'مريم العلمي', 'female', '2015-11-20', null,
    'الفاتحة', '2026-09-01', 'active', 'individual', 250, true, '2026-09-01'
  ),
  (
    '40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'adult',
    null, 'Fatima Zahra El Idrissi', 'فاطمة الزهراء الإدريسي', 'female', '1998-01-15', '0600000301',
    'جزء عم', '2026-09-01', 'active', 'individual', 300, false, null
  ),
  (
    '40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'adult',
    null, 'Abderrahman Tazi', 'عبد الرحمن التازي', 'male', '1987-05-09', '0600000302',
    'سورة الملك', '2026-09-01', 'active', 'individual', 300, false, null
  );

insert into public.groups (id, establishment_id, name, name_ar, level, teacher_id, gender_restriction)
values
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Cercle Al-Fajr', 'حلقة الفجر', 'مبتدئ', '20000000-0000-4000-8000-000000000003', 'male'),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Cercle Al-Yasmin', 'حلقة الياسمين', 'مبتدئ', '20000000-0000-4000-8000-000000000004', 'female'),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Cercle des adultes', 'حلقة الكبار', 'متوسط', '20000000-0000-4000-8000-000000000003', 'mixed');

insert into public.group_slots (establishment_id, group_id, weekday, start_time, end_time)
values
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 6, '09:00', '10:30'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 1, '17:00', '18:30'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 0, '10:00', '11:30'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 2, '17:00', '18:30'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', 3, '19:00', '20:30'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', 6, '18:00', '19:30');

insert into public.group_members (establishment_id, group_id, learner_id, joined_on)
values
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '2026-09-01'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '2026-09-01'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '2026-09-01'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000004', '2026-09-01'),
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000005', '2026-09-01');

insert into public.class_sessions (id, establishment_id, group_id, session_date, teacher_id)
values
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '2026-10-17', '20000000-0000-4000-8000-000000000003'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '2026-10-13', '20000000-0000-4000-8000-000000000004'),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', '2026-10-14', '20000000-0000-4000-8000-000000000003');

insert into public.attendance_marks (establishment_id, session_id, learner_id, status)
values
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'present'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'late'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', 'present'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000004', 'present'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000005', 'absent');

insert into public.quran_memorization_logs (
  establishment_id, learner_id, session_id, teacher_id, logged_on, kind, unit,
  surah_start, ayah_start, surah_end, ayah_end, appreciation
) values
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003',
    '2026-10-17', 'new', 'ayah', 1, 1, 1, 7, 'excellent'
  ),
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003',
    '2026-10-17', 'new', 'ayah', 2, 1, 2, 20, 'good'
  ),
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002',
    '60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003',
    '2026-10-17', 'new', 'ayah', 1, 1, 1, 7, 'acceptable'
  ),
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003',
    '60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004',
    '2026-10-13', 'new', 'ayah', 1, 1, 1, 7, 'excellent'
  ),
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003',
    '60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004',
    '2026-10-13', 'revision', 'ayah', 1, 1, 1, 7, 'good'
  ),
  (
    '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005',
    '60000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003',
    '2026-10-14', 'new', 'ayah', 67, 1, 67, 30, 'good'
  );

insert into public.quran_memorization_logs (
  establishment_id, learner_id, session_id, teacher_id, logged_on, kind, unit,
  hizb_number, thumn_start, thumn_end, appreciation
) values (
  '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000004',
  '60000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003',
  '2026-10-14', 'new', 'hizb', 60, 1, 2, 'good'
);

insert into public.payments (
  id, establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, guardian_id, recorded_by
) values (
  '70000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'ETUDES-2026-0001',
  400,
  'cash',
  '2026-09-05',
  'حسن بنعلي',
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002'
);

insert into public.payment_allocations (establishment_id, payment_id, guardian_id, period_year, period_month, amount_mad)
values (
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  2026, 9, 400
);

insert into public.payments (
  id, establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, guardian_id, learner_id, recorded_by
) values (
  '70000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'ETUDES-2026-0002',
  250,
  'transfer',
  '2026-09-12',
  'خديجة العلمي',
  '30000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000002'
);

insert into public.payment_allocations (establishment_id, payment_id, learner_id, period_year, period_month, amount_mad)
values (
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000003',
  2026, 9, 250
);

insert into public.receipt_counters (establishment_id, year, last_value)
values ('10000000-0000-4000-8000-000000000001', 2026, 2);

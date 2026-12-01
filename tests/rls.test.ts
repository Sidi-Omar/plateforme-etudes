import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import reference from "../src/modules/quran/reference.json";

const ADMIN_A = "20000000-0000-4000-8000-000000000002";
const TEACHER_KHALID = "20000000-0000-4000-8000-000000000003";
const TEACHER_AMINA = "20000000-0000-4000-8000-000000000004";
const EST_A = "10000000-0000-4000-8000-000000000001";
const EST_B = "10000000-0000-4000-8000-0000000000b1";
const ADMIN_B = "20000000-0000-4000-8000-0000000000b2";
const LEARNER_B = "40000000-0000-4000-8000-0000000000b1";
const GUARDIAN_B = "30000000-0000-4000-8000-0000000000b1";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const MARYAM = "40000000-0000-4000-8000-000000000003";
const BOYS = "50000000-0000-4000-8000-000000000001";

type Db = PGlite;

let db: Db;

async function asUser<T extends Record<string, unknown>>(
  userId: string,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await tx.query(`set local role authenticated`);
    const result = await tx.query<T>(sql, params);
    return result.rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  const migrations = readdirSync(resolve("supabase/migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('${ADMIN_A}', 'admin@demo.local', 'x', now()),
      ('${TEACHER_KHALID}', 'teacher@demo.local', 'x', now()),
      ('${TEACHER_AMINA}', 'teacher2@demo.local', 'x', now()),
      ('${ADMIN_B}', 'other@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(`
    insert into public.establishments (id, name, name_ar, city) values
      ('${EST_B}', 'Centre Al-Huda', 'مركز الهدى', 'Rabat');
    insert into public.profiles (id, establishment_id, role, full_name, full_name_ar) values
      ('${ADMIN_B}', '${EST_B}', 'center_admin', 'Nadia Bennani', 'نادية بناني');
    insert into public.guardians (id, establishment_id, full_name, full_name_ar, phone) values
      ('${GUARDIAN_B}', '${EST_B}', 'Omar Fictif', 'عمر الافتراضي', '0600000999');
    insert into public.learners (
      id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date,
      starting_level, enrollment_date, guardian_consent, guardian_consent_at, monthly_fee_mad
    ) values (
      '${LEARNER_B}', '${EST_B}', 'child', '${GUARDIAN_B}', 'Lina Fictif', 'لينا الافتراضية',
      'female', '2017-01-01', 'الفاتحة', '2026-09-01', true, '2026-09-01', 200
    );
  `);
}, 30000);

describe("row level security", () => {
  it("loads the Hafs reference pack", async () => {
    const surahs = await db.query<{ count: string }>(`select count(*)::text as count from quran_surahs`);
    const hizbs = await db.query<{ number: number; end_ayah: number; start_surah: number }>(
      `select number, end_ayah, start_surah from quran_hizbs where number in (1, 60) order by number`,
    );
    expect(Number(surahs.rows[0].count)).toBe(114);
    expect(hizbs.rows[0]).toMatchObject({ number: 1, end_ayah: reference.hizbs[0].endAyah });
    expect(hizbs.rows[1]).toMatchObject({
      number: 60,
      start_surah: reference.hizbs[59].startSurah,
    });
  });

  it("hides learners from another establishment", async () => {
    const seenByA = await asUser<{ id: string }>(ADMIN_A, `select id from learners order by id`);
    const seenByB = await asUser<{ id: string }>(ADMIN_B, `select id from learners`);
    expect(seenByA.map((row) => row.id)).not.toContain(LEARNER_B);
    expect(seenByA).toHaveLength(5);
    expect(seenByB.map((row) => row.id)).toEqual([LEARNER_B]);
  });

  it("returns the id of a learner the center admin just created", async () => {
    const created = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into learners (
        establishment_id, kind, full_name, full_name_ar, gender, birth_date, phone, enrollment_date
      ) values ($1, 'adult', 'Retour', 'عودة', 'male', '1990-01-01', '0600001111', '2026-10-20')
      returning id`,
      [EST_A],
    );
    expect(created).toHaveLength(1);
    const hidden = await asUser<{ id: string }>(TEACHER_KHALID, `select id from learners where id = $1`, [
      created[0].id,
    ]);
    expect(hidden).toEqual([]);
  });

  it("rejects a cross-tenant insert", async () => {
    await expect(
      asUser(
        ADMIN_A,
        `insert into learners (
          establishment_id, kind, full_name, full_name_ar, gender, enrollment_date, monthly_fee_mad
        ) values ($1, 'adult', 'Intrus', 'دخيل', 'male', '2026-10-01', 100)`,
        [EST_B],
      ),
    ).rejects.toThrow();
  });

  it("limits a teacher to learners in the groups they teach", async () => {
    const khalid = await asUser<{ id: string }>(TEACHER_KHALID, `select id from learners order by full_name`);
    const amina = await asUser<{ id: string }>(TEACHER_AMINA, `select id from learners`);
    const khalidIds = khalid.map((row) => row.id);
    expect(khalidIds).toContain(YOUSSEF);
    expect(khalidIds).not.toContain(MARYAM);
    expect(khalidIds).not.toContain(LEARNER_B);
    expect(amina.map((row) => row.id)).toEqual([MARYAM]);
  });

  it("hides payments and the audit log from teachers", async () => {
    const payments = await asUser(TEACHER_KHALID, `select id from payments`);
    const audit = await asUser(TEACHER_KHALID, `select id from audit_log`);
    expect(payments).toEqual([]);
    expect(audit).toEqual([]);
  });

  it("keeps audit rows inside the establishment", async () => {
    const auditA = await asUser<{ entity_id: string }>(
      ADMIN_A,
      `select entity_id from audit_log where entity = 'learner'`,
    );
    const auditB = await asUser<{ entity_id: string }>(
      ADMIN_B,
      `select entity_id from audit_log where entity = 'learner'`,
    );
    expect(auditA.map((row) => row.entity_id)).toContain(YOUSSEF);
    expect(auditA.map((row) => row.entity_id)).not.toContain(LEARNER_B);
    expect(auditB.map((row) => row.entity_id)).toEqual([LEARNER_B]);
  });

  it("blocks a teacher from writing memorization for a learner outside their groups", async () => {
    await expect(
      asUser(
        TEACHER_KHALID,
        `insert into quran_memorization_logs (
          establishment_id, learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end
        ) values ($1, $2, '2026-10-20', 'new', 'ayah', 1, 1, 1, 7)`,
        [EST_A, MARYAM],
      ),
    ).rejects.toThrow();

    const inserted = await asUser<{ id: string }>(
      TEACHER_KHALID,
      `insert into quran_memorization_logs (
        establishment_id, learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end
      ) values ($1, $2, '2026-10-20', 'revision', 'ayah', 1, 1, 1, 7)
      returning id`,
      [EST_A, YOUSSEF],
    );
    expect(inserted).toHaveLength(1);
  });

  it("rejects a learner whose gender does not match the halaqa", async () => {
    await expect(
      asUser(
        ADMIN_A,
        `insert into group_members (group_id, learner_id, joined_on) values ($1, $2, '2026-10-20')`,
        [BOYS, MARYAM],
      ),
    ).rejects.toThrow(/gender_mismatch/);
  });

  it("prevents a center admin from reading the other center", async () => {
    const centers = await asUser<{ id: string }>(ADMIN_A, `select id from establishments`);
    expect(centers.map((row) => row.id)).toEqual([EST_A]);
  });

  it("shows the platform name to every role and lets only the super-admin rename it", async () => {
    const seen = await asUser<{ name_fr: string; name_ar: string }>(
      TEACHER_KHALID,
      `select name_fr, name_ar from platform_settings`,
    );
    expect(seen[0]).toEqual({ name_fr: "Plateforme Études", name_ar: "منصة الدراسات" });
    const blocked = await asUser<{ name_fr: string }>(
      ADMIN_A,
      `update platform_settings set name_fr = 'Autre' where id returning name_fr`,
    );
    expect(blocked).toEqual([]);
    const renamed = await asUser<{ name_fr: string }>(
      "20000000-0000-4000-8000-000000000001",
      `update platform_settings set name_fr = 'Autre nom' where id returning name_fr`,
    );
    expect(renamed[0].name_fr).toBe("Autre nom");
  });

  it("enables forced row level security and leaves anon with no table privileges", async () => {
    const tables = await db.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean; policies: string }>(
      `select c.relname,
              c.relrowsecurity,
              c.relforcerowsecurity,
              (select count(*)::text from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
       order by c.relname`,
    );
    expect(tables.rows.length).toBeGreaterThan(0);
    for (const table of tables.rows) {
      expect(table.relrowsecurity, table.relname).toBe(true);
      expect(table.relforcerowsecurity, table.relname).toBe(true);
      expect(Number(table.policies), table.relname).toBeGreaterThan(0);
    }
    const anon = await db.query<{ table_name: string }>(
      `select table_name from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public'`,
    );
    expect(anon.rows).toEqual([]);
  });

  it("numbers the next receipt with the platform prefix", async () => {
    const rows = await asUser<{ receipt_number: string }>(
      ADMIN_A,
      `insert into payments (
         establishment_id, receipt_number, amount_mad, method, paid_on, payer_name
       ) values ($1, '', 15, 'cash', '2026-10-21', 'Numérotation')
       returning receipt_number`,
      [EST_A],
    );
    expect(rows[0].receipt_number).toMatch(/^ETUDES-\d{4}-\d{4}$/);
  });

  it("keeps helper functions off the API and avoids overlapping select policies", async () => {
    const helpers = await db.query<{ proname: string }>(
      `select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in (
           'current_role', 'is_super_admin', 'current_establishment_id',
           'in_establishment', 'teaches_group', 'can_view_learner'
         )`,
    );
    expect(helpers.rows).toEqual([]);

    const privileges = await db.query<{ name: string; authenticated: boolean; anon: boolean }>(
      `select name,
              has_function_privilege('authenticated', signature, 'execute') as authenticated,
              has_function_privilege('anon', signature, 'execute') as anon
       from (values
         ('protect_profile', 'public.protect_profile()'),
         ('touch_updated_at', 'public.touch_updated_at()'),
         ('sync_group_child', 'public.sync_group_child()'),
         ('validate_group_teacher', 'public.validate_group_teacher()'),
         ('sync_session', 'public.sync_session()'),
         ('sync_attendance', 'public.sync_attendance()'),
         ('sync_memo', 'public.sync_memo()'),
         ('sync_payment_recorder', 'public.sync_payment_recorder()'),
         ('sync_allocation', 'public.sync_allocation()'),
         ('audit_sensitive', 'public.audit_sensitive()'),
         ('enforce_allocation_total', 'public.enforce_allocation_total()'),
         ('next_receipt_number', 'public.next_receipt_number(uuid)'),
         ('private_is_super_admin', 'private.is_super_admin()')
       ) as checks(name, signature)`,
    );
    const byName = Object.fromEntries(privileges.rows.map((row) => [row.name, row]));
    for (const name of [
      "protect_profile",
      "touch_updated_at",
      "sync_group_child",
      "validate_group_teacher",
      "sync_session",
      "sync_attendance",
      "sync_memo",
      "sync_payment_recorder",
      "sync_allocation",
      "audit_sensitive",
      "enforce_allocation_total",
    ]) {
      expect(byName[name].authenticated, name).toBe(false);
      expect(byName[name].anon, name).toBe(false);
    }
    expect(byName.next_receipt_number.authenticated).toBe(false);
    expect(byName.next_receipt_number.anon).toBe(false);
    expect(byName.private_is_super_admin.authenticated).toBe(true);
    expect(byName.private_is_super_admin.anon).toBe(false);

    const overlap = await db.query<{ tablename: string; policies: string }>(
      `select tablename, count(*)::text as policies
       from pg_policies
       where schemaname = 'public' and cmd in ('SELECT', 'ALL')
       group by tablename
       having count(*) > 1`,
    );
    expect(overlap.rows).toEqual([]);

    const bareUid = await db.query<{ polname: string }>(
      `select pol.polname
       from pg_policy pol
       join pg_class c on c.oid = pol.polrelid
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and (
           pg_get_expr(pol.polqual, pol.polrelid) ~ 'auth\\.uid\\(\\)'
           or pg_get_expr(pol.polwithcheck, pol.polrelid) ~ 'auth\\.uid\\(\\)'
         )
         and (
           pg_get_expr(pol.polqual, pol.polrelid) !~ '\\( SELECT auth\\.uid\\(\\)'
           and coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '') !~ '\\( SELECT auth\\.uid\\(\\)'
         )`,
    );
    expect(bareUid.rows).toEqual([]);

    const indexes = await db.query<{ count: string }>(
      `select count(*)::text as count
       from pg_indexes
       where schemaname = 'public'
         and indexname in (
           'guardians_establishment_idx', 'groups_establishment_idx', 'groups_teacher_idx',
           'group_slots_establishment_idx', 'group_slots_group_idx', 'group_members_establishment_idx',
           'sessions_establishment_idx', 'sessions_teacher_idx', 'attendance_establishment_idx',
           'attendance_learner_idx', 'quran_hizbs_start_surah_idx', 'quran_hizbs_end_surah_idx',
           'memo_establishment_idx', 'memo_session_idx', 'memo_teacher_idx',
           'payments_guardian_idx', 'payments_learner_idx', 'payments_recorded_by_idx',
           'allocations_establishment_idx', 'allocations_payment_idx', 'audit_actor_idx'
         )`,
    );
    expect(Number(indexes.rows[0].count)).toBe(21);
  });

  it("refuses a receipt number when the caller has no profile", async () => {
    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at)
       values ('c0000000-0000-4000-8000-000000000001', 'nop@demo.local', 'x', now())
       on conflict (id) do nothing`,
    );
    await expect(
      asUser(
        "c0000000-0000-4000-8000-000000000001",
        `select public.next_receipt_number($1) as next_receipt_number`,
        [EST_A],
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("rejects cross-establishment links, inverted memorization ranges, and over-allocation", async () => {
    await expect(
      asUser(
        ADMIN_A,
        `insert into learners (
          establishment_id, kind, guardian_id, full_name, full_name_ar, gender, enrollment_date,
          guardian_consent, guardian_consent_at
        ) values ($1, 'child', $2, 'X', 'س', 'male', '2026-10-01', true, '2026-10-01')`,
        [EST_A, GUARDIAN_B],
      ),
    ).rejects.toThrow(/foreign key|same_est/i);

    await expect(
      asUser(
        ADMIN_A,
        `insert into class_sessions (establishment_id, group_id, session_date, teacher_id)
         values ($1, $2, '2026-10-22', $3)`,
        [EST_A, BOYS, ADMIN_B],
      ),
    ).rejects.toThrow(/foreign key|same_est/i);

    await expect(
      asUser(
        ADMIN_A,
        `insert into quran_memorization_logs (
          learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end
        ) values ($1, '2026-10-20', 'new', 'ayah', 1, 300, 1, 301)`,
        [YOUSSEF],
      ),
    ).rejects.toThrow(/memo_range/);

    await expect(
      asUser(
        ADMIN_A,
        `insert into quran_memorization_logs (
          learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end
        ) values ($1, '2026-10-20', 'new', 'ayah', 5, 1, 2, 1)`,
        [YOUSSEF],
      ),
    ).rejects.toThrow(/memo_range/);

    await expect(
      asUser(
        ADMIN_A,
        `insert into payment_allocations (
          payment_id, guardian_id, period_year, period_month, amount_mad
        ) values ('70000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 2026, 11, 9999)`,
      ),
    ).rejects.toThrow(/allocation_exceeds_payment/);
  });

  it("attributes a teacher's memorization entry to that teacher and audits guardian edits", async () => {
    const forced = await asUser<{ teacher_id: string }>(
      TEACHER_KHALID,
      `insert into quran_memorization_logs (
        learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end, teacher_id
      ) values ($1, '2026-10-21', 'revision', 'ayah', 1, 1, 1, 3, $2)
      returning teacher_id`,
      [YOUSSEF, TEACHER_AMINA],
    );
    expect(forced[0].teacher_id).toBe(TEACHER_KHALID);

    await asUser(
      ADMIN_A,
      `update guardians set notes = 'contrôle audit' where id = '30000000-0000-4000-8000-000000000001'`,
    );
    const audit = await asUser<{ n: string }>(
      ADMIN_A,
      `select count(*)::text as n from audit_log
       where entity = 'guardian' and entity_id = '30000000-0000-4000-8000-000000000001'`,
    );
    expect(Number(audit[0].n)).toBeGreaterThan(0);
  });

  it("lets a super-admin record center activity without being stored as its teacher", async () => {
    const superId = "20000000-0000-4000-8000-000000000001";
    const memo = await asUser<{ teacher_id: string | null }>(
      superId,
      `insert into quran_memorization_logs (
        learner_id, logged_on, kind, unit, surah_start, ayah_start, surah_end, ayah_end, teacher_id
      ) values ($1, '2026-10-22', 'revision', 'ayah', 1, 1, 1, 2, $2)
      returning teacher_id`,
      [YOUSSEF, superId],
    );
    expect(memo[0].teacher_id).toBeNull();

    const session = await asUser<{ teacher_id: string | null }>(
      superId,
      `insert into class_sessions (group_id, session_date, teacher_id)
       values ($1, '2026-10-26', $2)
       returning teacher_id`,
      [BOYS, superId],
    );
    expect(session[0].teacher_id).toBeNull();

    const payment = await asUser<{ recorded_by: string | null }>(
      superId,
      `insert into payments (
        establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, recorded_by
      ) values ($1, 'ETUDES-2026-8888', 10, 'cash', '2026-10-20', 'X', $2)
      returning recorded_by`,
      [EST_A, superId],
    );
    expect(payment[0].recorded_by).toBeNull();
  });

  it("forces the teacher of a session they create and hides colleague phone numbers", async () => {
    const session = await asUser<{ teacher_id: string }>(
      TEACHER_KHALID,
      `insert into class_sessions (group_id, session_date, teacher_id)
       values ($1, '2026-10-27', $2)
       returning teacher_id`,
      [BOYS, TEACHER_AMINA],
    );
    expect(session[0].teacher_id).toBe(TEACHER_KHALID);

    await expect(
      asUser(TEACHER_KHALID, `select phone from profiles where id = $1`, [TEACHER_AMINA]),
    ).rejects.toThrow(/permission denied/);

    const masked = await asUser<{ phone: string | null; full_name: string }>(
      TEACHER_KHALID,
      `select full_name, phone from profiles_directory where id = $1`,
      [TEACHER_AMINA],
    );
    expect(masked[0].full_name).toBe("Amina Benjelloun");
    expect(masked[0].phone).toBeNull();

    const own = await asUser<{ phone: string }>(
      TEACHER_KHALID,
      `select phone from profiles_directory where id = $1`,
      [TEACHER_KHALID],
    );
    expect(own[0].phone).toBe("0600000102");

    const visible = await asUser<{ phone: string }>(
      ADMIN_A,
      `select phone from profiles_directory where id = $1`,
      [TEACHER_AMINA],
    );
    expect(visible[0].phone).toBe("0600000103");
  });

  it("blocks directory writes and self-assigned profiles, and still accepts an invitation", async () => {
    const nop = "c0000000-0000-4000-8000-000000000099";
    const invite = "d0000000-0000-4000-8000-000000000099";
    const view = await db.query<{ invoker: string; insertable: string }>(
      `select coalesce((
         select option_value from pg_options_to_table(reloptions) where option_name = 'security_invoker'
       ), 'off') as invoker,
       (
         select is_insertable_into from information_schema.views
         where table_schema = 'public' and table_name = 'profiles_directory'
       ) as insertable
       from pg_class where oid = 'public.profiles_directory'::regclass`,
    );
    expect(view.rows[0].invoker).toMatch(/^(true|on)$/);
    expect(view.rows[0].insertable).toBe("NO");

    const grants = await db.query<{ can_select: boolean; can_insert: boolean; can_update: boolean; can_delete: boolean }>(
      `select has_table_privilege('authenticated', 'public.profiles_directory', 'select') as can_select,
              has_table_privilege('authenticated', 'public.profiles_directory', 'insert') as can_insert,
              has_table_privilege('authenticated', 'public.profiles_directory', 'update') as can_update,
              has_table_privilege('authenticated', 'public.profiles_directory', 'delete') as can_delete`,
    );
    expect(grants.rows[0]).toEqual({
      can_select: true,
      can_insert: false,
      can_update: false,
      can_delete: false,
    });
    const guard = await db.query<{ authenticated: boolean; anon: boolean }>(
      `select has_function_privilege('authenticated', 'public.guard_profile_membership()', 'execute') as authenticated,
              has_function_privilege('anon', 'public.guard_profile_membership()', 'execute') as anon`,
    );
    expect(guard.rows[0]).toEqual({ authenticated: false, anon: false });

    await expect(
      asUser(nop, `insert into profiles (id, role, full_name) values ($1, 'super_admin', 'X')`, [nop]),
    ).rejects.toThrow(/forbidden/);
    await expect(
      asUser(nop, `insert into profiles_directory (id, role, full_name) values ($1, 'super_admin', 'X')`, [nop]),
    ).rejects.toThrow();
    await expect(
      asUser(TEACHER_KHALID, `delete from profiles_directory where id = $1`, [TEACHER_AMINA]),
    ).rejects.toThrow();
    await expect(
      asUser(
        ADMIN_A,
        `insert into profiles (id, establishment_id, role, full_name) values ($1, $2, 'teacher', 'Self')`,
        [ADMIN_A, EST_A],
      ),
    ).rejects.toThrow(/forbidden/);

    await db.exec(
      `insert into auth.users (id, email) values ('${invite}', 'invite-vitest@demo.local')`,
    );
    const created = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into profiles (id, establishment_id, role, full_name)
       values ($1, $2, 'teacher', 'Invite') returning id`,
      [invite, EST_A],
    );
    expect(created[0].id).toBe(invite);
    const ownPhone = await asUser<{ phone: string }>(
      ADMIN_A,
      `select phone from profiles_directory where id = $1`,
      [ADMIN_A],
    );
    expect(ownPhone[0].phone).toBe("0600000101");
    const teachers = await asUser<{ id: string; phone: string | null }>(
      ADMIN_A,
      `select id, phone from profiles_directory where role = 'teacher' order by full_name`,
    );
    expect(teachers.find((row) => row.id === TEACHER_AMINA)?.phone).toBe("0600000103");
    expect(teachers.find((row) => row.id === TEACHER_KHALID)?.phone).toBe("0600000102");
    const teacherSelf = await asUser<{ phone: string; full_name: string }>(
      TEACHER_KHALID,
      `select full_name, phone from profiles_directory where id = $1`,
      [TEACHER_KHALID],
    );
    expect(teacherSelf[0]).toMatchObject({ full_name: "Khalid Benmoussa", phone: "0600000102" });
    const superView = await asUser<{ phone: string }>(
      "20000000-0000-4000-8000-000000000001",
      `select phone from profiles_directory where id = $1`,
      [TEACHER_AMINA],
    );
    expect(superView[0].phone).toBe("0600000103");
    const phone = await asUser<{ phone: string | null }>(
      TEACHER_KHALID,
      `select phone from profiles_directory where id = $1`,
      [invite],
    );
    expect(phone[0].phone).toBeNull();
    await expect(asUser(ADMIN_A, `delete from profiles where id = $1`, [invite])).rejects.toThrow(
      /permission denied|row-level security/,
    );
    await db.exec(`delete from profiles where id = '${invite}'`);
    await db.exec(`delete from auth.users where id = '${invite}'`);
  });

  it("lets a teacher add a learner by placing it in one of his circles (EF-157)", async () => {
    // "returning id" is refused: the new learner is in no circle the teacher reads yet.
    await expect(
      asUser(
        TEACHER_KHALID,
        `insert into learners (establishment_id, kind, full_name, full_name_ar, gender, birth_date, phone, enrollment_date)
         values ($1, 'adult', 'Nouveau Prof', 'جديد', 'male', '1995-01-01', '0600002222', '2026-11-10') returning id`,
        [EST_A],
      ),
    ).rejects.toThrow();
    const id = "40000000-0000-4000-8000-0000000000e1";
    const seen = await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [TEACHER_KHALID]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: TEACHER_KHALID, role: "authenticated" }),
      ]);
      await tx.query(`set local role authenticated`);
      await tx.query(
        `insert into learners (id, establishment_id, kind, full_name, full_name_ar, gender, birth_date, phone, enrollment_date)
         values ($1, $2, 'adult', 'Nouveau Prof', 'جديد', 'male', '1995-01-01', '0600002222', '2026-11-10')`,
        [id, EST_A],
      );
      await tx.query(
        `insert into group_members (group_id, learner_id, joined_on) values ($1, $2, least('2026-11-10'::date, current_date))`,
        [BOYS, id],
      );
      return (await tx.query<{ id: string }>(`select id from learners where id = $1`, [id])).rows;
    });
    expect(seen.map((row) => row.id)).toEqual([id]);
    await db.exec(`delete from group_members where learner_id = '${id}'; delete from learners where id = '${id}'`);
  });
});

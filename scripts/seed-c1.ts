/**
 * Minimal local-only seed: centre C1, teacher PRF1, learners APR1 & APR2, circle C1-Cercle.
 * Stop the Next/PGlite server before running.
 * Idempotent: skips if C1 already exists.
 */
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword } from "../src/lib/auth/passwords.ts";
import { DEMO_PASSWORD } from "../src/lib/mode.ts";

const EST = "c1000000-0000-4000-8000-000000000001";
const TEACHER = "c1000000-0000-4000-8000-000000000010";
const GROUP = "c1000000-0000-4000-8000-000000000020";
const APR1 = "c1000000-0000-4000-8000-000000000031";
const APR2 = "c1000000-0000-4000-8000-000000000032";
const MEM1 = "c1000000-0000-4000-8000-000000000041";
const MEM2 = "c1000000-0000-4000-8000-000000000042";
const EMAIL = "prf1@demo.local";

async function main() {
  const dataDir = resolve(process.cwd(), ".data/pglite");
  const db = new PGlite(dataDir);
  try {
    const ready = await db.query<{ name: string | null }>(
      `select to_regclass('public.schema_meta') as name`,
    );
    if (!ready.rows[0]?.name) {
      throw new Error("Base de démo absente. Lancez npm run dev une fois, puis relancez.");
    }
    const existing = await db.query<{ id: string }>(
      `select id from establishments where id = $1 or lower(name) = 'c1'`,
      [EST],
    );
    if (existing.rows.length) {
      console.log("C1 déjà présent — rien à écrire.");
      const check = await db.query(
        `select e.name as centre, p.full_name as prof, u.email,
                g.name as cercle,
                (select count(*)::int from group_members gm where gm.group_id = g.id and gm.left_on is null) as membres
         from establishments e
         left join profiles p on p.establishment_id = e.id and p.role = 'teacher' and p.id = $2
         left join auth.users u on u.id = p.id
         left join groups g on g.id = $3
         where e.id = $1`,
        [EST, TEACHER, GROUP],
      );
      console.log(JSON.stringify(check.rows, null, 2));
      return;
    }

    const passwordHash = hashPassword(DEMO_PASSWORD);

    await db.query(
      `insert into establishments (id, name, name_ar, city)
       values ($1, 'C1', 'C1', 'Test')`,
      [EST],
    );

    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at)
       values ($1, $2, $3, now())
       on conflict (id) do update set email = excluded.email, encrypted_password = excluded.encrypted_password`,
      [TEACHER, EMAIL, passwordHash],
    );

    await db.query(
      `insert into profiles (id, establishment_id, role, full_name, full_name_ar)
       values ($1, $2, 'teacher', 'PRF1', 'PRF1')`,
      [TEACHER, EST],
    );

    await db.query(
      `insert into groups (id, establishment_id, name, name_ar, level, teacher_id, gender_restriction)
       values ($1, $2, 'C1-Cercle', 'C1-Cercle', 'test', $3, 'mixed'::public.group_gender)`,
      [GROUP, EST, TEACHER],
    );

    for (const [id, name] of [
      [APR1, "APR1"],
      [APR2, "APR2"],
    ] as const) {
      await db.query(
        `insert into learners (
           id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender,
           enrollment_date, status, billing_mode, monthly_fee_mad, guardian_consent
         ) values (
           $1, $2, 'adult'::public.learner_kind, null, $3, $3, 'male'::public.gender,
           current_date, 'active', 'individual', 0, false
         )`,
        [id, EST, name],
      );
    }

    await db.query(
      `insert into group_members (id, establishment_id, group_id, learner_id, joined_on, left_on)
       values
         ($1, $3, $4, $5, current_date, null),
         ($2, $3, $4, $6, current_date, null)`,
      [MEM1, MEM2, EST, GROUP, APR1, APR2],
    );

    const verify = await db.query(
      `select e.name as centre,
              (select count(*)::int from profiles p where p.establishment_id = e.id and p.role = 'teacher') as profs,
              (select count(*)::int from learners l where l.establishment_id = e.id) as apprentis,
              g.name as cercle,
              (select string_agg(l.full_name, ', ' order by l.full_name)
                 from group_members gm join learners l on l.id = gm.learner_id
                where gm.group_id = g.id and gm.left_on is null) as membres,
              (select email from auth.users where id = $2) as login_prof
       from establishments e
       join groups g on g.establishment_id = e.id
       where e.id = $1`,
      [EST, TEACHER],
    );
    console.log("OK C1 créé.");
    console.log(JSON.stringify(verify.rows, null, 2));
    console.log(`Login prof: ${EMAIL}`);
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.includes(DEMO_PASSWORD) ? "Échec du peuplement C1." : message);
  process.exit(1);
});

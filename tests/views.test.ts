import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADMIN_A = "20000000-0000-4000-8000-000000000002";
const TEACHER_KHALID = "20000000-0000-4000-8000-000000000003";
const TEACHER_AMINA = "20000000-0000-4000-8000-000000000004";
const SUPER = "20000000-0000-4000-8000-000000000001";
const EST_A = "10000000-0000-4000-8000-000000000001";
const ADMIN_B = "20000000-0000-4000-8000-0000000000b2";
const EST_B = "10000000-0000-4000-8000-0000000000b1";

let db: PGlite;

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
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
      ('${SUPER}', 'super@demo.local', 'x', now()),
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
  `);
}, 30000);

describe("view preferences stay inside the account", () => {
  it("hides another teacher's columns, and refuses a shared view from a teacher", async () => {
    await asUser(
      TEACHER_KHALID,
      `insert into view_preferences (user_id, establishment_id, screen, columns)
       values ($1, $2, 'learners', array['name','group','level'])`,
      [TEACHER_KHALID, EST_A],
    );
    const amina = await asUser(TEACHER_AMINA, `select user_id from view_preferences`);
    expect(amina).toEqual([]);
    const admin = await asUser(ADMIN_A, `select user_id from view_preferences`);
    expect(admin).toEqual([]);
    const superRows = await asUser(SUPER, `select user_id from view_preferences`);
    expect(superRows).toEqual([]);
    await expect(
      asUser(
        TEACHER_KHALID,
        `insert into view_preferences (user_id, establishment_id, screen, columns)
         values ($1, $2, 'learners', array['name'])`,
        [TEACHER_AMINA, EST_A],
      ),
    ).rejects.toThrow();
    await expect(
      asUser(
        TEACHER_KHALID,
        `insert into saved_views (user_id, establishment_id, screen, name, columns, shared)
         values ($1, $2, 'learners', 'Assiduité', array['name','absences'], true)`,
        [TEACHER_KHALID, EST_A],
      ),
    ).rejects.toThrow();
  });

  it("shows a shared center view to the teacher, and not to another center", async () => {
    await asUser(
      ADMIN_A,
      `insert into saved_views (user_id, establishment_id, screen, name, columns, shared)
       values ($1, $2, 'learners', 'Assiduité', array['name','absences'], true)`,
      [ADMIN_A, EST_A],
    );
    const khalid = await asUser<{ name: string }>(TEACHER_KHALID, `select name from saved_views where shared`);
    expect(khalid.map((row) => row.name)).toEqual(["Assiduité"]);
    const other = await asUser(ADMIN_B, `select name from saved_views`);
    expect(other).toEqual([]);
    const own = await asUser<{ id: string; name: string }>(ADMIN_A, `select id, name from saved_views`);
    expect(own.map((row) => row.name)).toContain("Assiduité");
    const id = own.find((row) => row.name === "Assiduité")?.id;
    const renamed = await asUser<{ name: string }>(ADMIN_A, `update saved_views set name = 'Suivi' where id = $1 returning name`, [id]);
    expect(renamed).toEqual([{ name: "Suivi" }]);
    const stolen = await asUser(TEACHER_KHALID, `update saved_views set name = 'Pirate' where id = $1 returning id`, [id]);
    expect(stolen).toEqual([]);
    const still = await asUser<{ name: string }>(ADMIN_A, `select name from saved_views where id = $1`, [id]);
    expect(still).toEqual([{ name: "Suivi" }]);
    await asUser(
      TEACHER_KHALID,
      `insert into saved_views (user_id, establishment_id, screen, name, columns, shared)
       values ($1, $2, 'learners', 'Perso', array['name'], false)`,
      [TEACHER_KHALID, EST_A],
    );
    await expect(
      asUser(TEACHER_KHALID, `update saved_views set shared = true where name = 'Perso'`),
    ).rejects.toThrow();
    const removed = await asUser(ADMIN_A, `delete from saved_views where id = $1 returning id`, [id]);
    expect(removed).toHaveLength(1);
    const gone = await asUser(TEACHER_KHALID, `select id from saved_views where id = $1`, [id]);
    expect(gone).toEqual([]);
  });

  it("keeps text size and density on the account that chose them", async () => {
    await asUser(
      TEACHER_KHALID,
      `insert into display_preferences (user_id, establishment_id, text_size, density)
       values ($1, $2, 'xlarge', 'compact')`,
      [TEACHER_KHALID, EST_A],
    );
    const own = await asUser<{ text_size: string; density: string }>(
      TEACHER_KHALID,
      `select text_size, density from display_preferences`,
    );
    expect(own).toEqual([{ text_size: "xlarge", density: "compact" }]);
    const circle = await asUser<{ circle_parts: number }>(
      TEACHER_KHALID,
      `update display_preferences set circle_parts = 16 where user_id = $1 returning circle_parts`,
      [TEACHER_KHALID],
    );
    expect(circle).toEqual([{ circle_parts: 16 }]);
    const amina = await asUser(TEACHER_AMINA, `select text_size from display_preferences`);
    expect(amina).toEqual([]);
    await expect(
      asUser(
        TEACHER_AMINA,
        `update display_preferences set text_size = 'normal' where user_id = $1`,
        [TEACHER_KHALID],
      ),
    ).resolves.toEqual([]);
  });
});

describe("center logos stay inside the center", () => {
  it("creates a bucket without a session, and lets only direction or super admin write the logo", async () => {
    const fresh = "10000000-0000-4000-8000-0000000000c1";
    await db.exec(`insert into public.establishments (id, name, name_ar, city) values ('${fresh}', 'Centre Test', 'مركز التجربة', 'Fès')`);
    const created = await db.query<{ id: string }>(`select id from storage.buckets where id = '${fresh}'`);
    expect(created.rows).toEqual([{ id: fresh }]);

    const ownBucket = await asUser<{ id: string }>(ADMIN_A, `select id from storage.buckets where id = $1`, [EST_A]);
    expect(ownBucket).toEqual([{ id: EST_A }]);
    const hiddenBucket = await asUser(ADMIN_B, `select id from storage.buckets where id = $1`, [EST_A]);
    expect(hiddenBucket).toEqual([]);
    await expect(
      asUser(ADMIN_A, `insert into storage.buckets (id, name, public) values ('nope', 'nope', false)`),
    ).rejects.toThrow();

    const teacher = await asUser(TEACHER_KHALID, `update establishments set logo_path = 'logo.png' where id = $1 returning id`, [EST_A]);
    expect(teacher).toEqual([]);
    const other = await asUser(ADMIN_B, `update establishments set logo_path = 'logo.png' where id = $1 returning id`, [EST_A]);
    expect(other).toEqual([]);
    const direction = await asUser<{ logo_path: string }>(
      ADMIN_A,
      `update establishments set logo_path = 'logo.png' where id = $1 returning logo_path`,
      [EST_A],
    );
    expect(direction).toEqual([{ logo_path: "logo.png" }]);
    const cleared = await asUser<{ logo_path: string | null }>(
      SUPER,
      `update establishments set logo_path = null where id = $1 returning logo_path`,
      [EST_A],
    );
    expect(cleared).toEqual([{ logo_path: null }]);

    await expect(
      asUser(TEACHER_KHALID, `insert into storage.objects (bucket_id, name) values ($1, 'logo.png')`, [EST_A]),
    ).rejects.toThrow();
    await asUser(ADMIN_A, `insert into storage.objects (bucket_id, name) values ($1, 'logo.png')`, [EST_A]);
    const seen = await asUser<{ name: string }>(TEACHER_KHALID, `select name from storage.objects where bucket_id = $1`, [EST_A]);
    expect(seen).toEqual([{ name: "logo.png" }]);
    const foreign = await asUser(ADMIN_B, `select name from storage.objects where bucket_id = $1`, [EST_A]);
    expect(foreign).toEqual([]);
    const blocked = await asUser(ADMIN_B, `delete from storage.objects where bucket_id = $1 returning name`, [EST_A]);
    expect(blocked).toEqual([]);
    const removed = await asUser<{ name: string }>(ADMIN_A, `delete from storage.objects where bucket_id = $1 returning name`, [EST_A]);
    expect(removed).toEqual([{ name: "logo.png" }]);
  });
});

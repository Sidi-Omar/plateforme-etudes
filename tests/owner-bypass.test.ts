import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// 1.0.13c — the owner (Supabase SQL editor: no JWT) and service_role skip every business guard;
// signed-in application users keep all of them.
const SUPER = "20000000-0000-4000-8000-000000000001";
const ADMIN = "20000000-0000-4000-8000-000000000002";
const TEACHER = "20000000-0000-4000-8000-000000000003";
const EST = "10000000-0000-4000-8000-000000000001";
const GROUP_MALE = "50000000-0000-4000-8000-000000000001";
const GROUP_FEMALE = "50000000-0000-4000-8000-000000000002";
const MARYAM = "40000000-0000-4000-8000-000000000003";

let db: PGlite;

async function as(claims: Record<string, unknown> | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    if (claims) {
      if (claims.sub) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [claims.sub]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      if (claims.role === "authenticated") await tx.query(`set local role authenticated`);
    }
    return (await tx.query(sql, params)).rows;
  });
}
const user = (id: string) => ({ sub: id, role: "authenticated" });

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  const users = ["01", "02", "03", "04"].map((n) => `20000000-0000-4000-8000-0000000000${n}`);
  await db.exec(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ` +
      users.map((u, i) => `('${u}', 'u${i}@demo.local', 'x', now())`).join(", "),
  );
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
}, 120000);

describe("signed-in application users keep every guard", () => {
  it("teacher cannot change his own role", async () => {
    await expect(as(user(TEACHER), `update profiles set role = 'center_admin' where id = $1`, [TEACHER])).rejects.toThrow(/forbidden/);
  });
  it("director cannot deactivate himself (last / self)", async () => {
    await expect(as(user(ADMIN), `update profiles set active = false where id = $1`, [ADMIN])).rejects.toThrow(/self_deactivate/);
  });
  it("director cannot rename the centre", async () => {
    await expect(as(user(ADMIN), `update establishments set name = 'X' where id = $1`, [EST])).rejects.toThrow(/forbidden/);
  });
  it("director can record a child with no parent and no consent", async () => {
    const created = await as(user(ADMIN), `insert into learners (establishment_id, kind, full_name, full_name_ar, gender, enrollment_date, billing_mode, monthly_fee_mad)
        values ($1, 'child', 'Test Mineur', 'تجربة', 'male', current_date, 'individual', 0) returning id`, [EST]);
    expect(created[0]).toHaveProperty("id");
  });

  it("director records a duty in free text, without a new security role", async () => {
    await as(user(ADMIN), `insert into center_staff (establishment_id, full_name, duty) values ($1, 'Stagiaire', 'متدرب')`, [EST]);
    expect(await as(user(ADMIN), `select duty from center_staff where full_name = 'Stagiaire'`)).toEqual([{ duty: "متدرب" }]);
    await as(user(ADMIN), `update profiles set duty = 'أستاذ' where id = $1 and role = 'teacher'`, [TEACHER]);
    expect(await as(user(ADMIN), `select duty from profiles_directory where id = $1`, [TEACHER])).toEqual([{ duty: "أستاذ" }]);
  });

  it("director can record a staff member with no e-mail and no login", async () => {
    const created = await as(user(ADMIN), `insert into center_staff (establishment_id, full_name, full_name_ar)
        values ($1, 'Surveillant', 'مراقب') returning id`, [EST]);
    expect(created[0]).toHaveProperty("id");
    const logins = await db.query(`select 1 from auth.users where email = 'surveillant@demo.local'`);
    expect(logins.rows).toHaveLength(0);
  });
  it("director cannot put a girl in a boys' circle", async () => {
    await expect(
      as(user(ADMIN), `insert into group_members (group_id, learner_id, joined_on) values ($1, $2, current_date)`, [GROUP_MALE, MARYAM]),
    ).rejects.toThrow(/gender_mismatch/);
  });
  it("owner_bypass() is false for a signed-in user", async () => {
    const rows = await as(user(ADMIN), `select private.owner_bypass() as b`);
    expect(rows[0]).toEqual({ b: false });
  });
});

describe("owner (SQL editor, no JWT) and service_role skip the business guards", () => {
  it("renames the super admin without set_config", async () => {
    await as(null, `update profiles set full_name = 'Omar Lhaj', full_name_ar = 'عمر' where role = 'super_admin'`);
    expect((await db.query(`select full_name from profiles where id = $1`, [SUPER])).rows[0]).toEqual({ full_name: "Omar Lhaj" });
  });
  it("deactivates the last director of a centre, then reactivates him", async () => {
    await as(null, `update profiles set active = false where id = $1`, [ADMIN]);
    expect((await db.query(`select active from profiles where id = $1`, [ADMIN])).rows[0]).toEqual({ active: false });
    await as(null, `update profiles set active = true where id = $1`, [ADMIN]);
  });
  it("changes a role (teacher -> director) and a centre field", async () => {
    await as(null, `update profiles set role = 'center_admin' where id = $1`, [TEACHER]);
    await as(null, `update establishments set name = 'Centre Renommé', city = 'Rabat' where id = $1`, [EST]);
    expect((await db.query(`select name from establishments where id = $1`, [EST])).rows[0]).toEqual({ name: "Centre Renommé" });
  });
  it("creates a minor without guardian and puts a boy in the girls' circle", async () => {
    const created = await as(null, `insert into learners (establishment_id, kind, full_name, full_name_ar, gender, enrollment_date, billing_mode, monthly_fee_mad)
      values ($1, 'child', 'Test Mineur', 'تجربة', 'male', current_date, 'individual', 0) returning id`, [EST]);
    const kid = (created[0] as { id: string }).id;
    await as(null, `insert into group_members (group_id, learner_id, joined_on) values ($1, $2, current_date)`, [GROUP_FEMALE, kid]);
    const rows = await db.query<{ establishment_id: string }>(
      `select establishment_id from group_members where group_id = $1 and learner_id = $2`, [GROUP_FEMALE, kid]);
    expect(rows.rows[0].establishment_id).toBe(EST); // the automatic fill-in still runs
  });
  it("inserts and deletes a director profile directly", async () => {
    await as(null, `delete from profiles where id = $1`, ["20000000-0000-4000-8000-000000000004"]);
    expect((await db.query(`select 1 from profiles where id = $1`, ["20000000-0000-4000-8000-000000000004"])).rows.length).toBe(0);
    await as(null, `insert into profiles (id, establishment_id, role, full_name) values ($1, $2, 'center_admin', 'Retour')`,
      ["20000000-0000-4000-8000-000000000004", EST]);
  });
  it("service_role also skips them", async () => {
    await as({ role: "service_role" }, `update profiles set full_name = 'Via service' where id = $1`, [SUPER]);
    const rows = await as({ role: "service_role" }, `select private.owner_bypass() as b`);
    expect(rows[0]).toEqual({ b: true });
  });
  it("CHECK constraints still apply (not removed)", async () => {
    await expect(as(null, `update profiles set establishment_id = $1 where id = $2`, [EST, SUPER])).rejects.toThrow(/profile_scope/);
  });
});

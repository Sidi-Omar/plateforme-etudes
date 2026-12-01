import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// 1.0.13c — permanent deletion of a centre (hard_delete_establishment + audit skip).
const SUPER = "20000000-0000-4000-8000-000000000001";
const ADMIN_A = "20000000-0000-4000-8000-000000000002";
const EST_A = "10000000-0000-4000-8000-000000000001";
const UUID = /([0-9a-f]{8}-0000-4000-8000-)(00)([0-9a-f]{10})/g;

/** Same ids as the An-Nour demo seed, with a different prefix: a full throwaway centre. */
function clone(sql: string, tag: string, name: string) {
  return sql
    .split("\n")
    .filter((line) => !line.includes(`'${SUPER}'`))
    .join("\n")
    .replace(UUID, (_m, a, _b, c) => `${a}${tag}${c}`)
    .replace(/Centre An-Nour/g, name);
}

const TABLES = [
  "profiles", "guardians", "learners", "groups", "group_slots", "group_members", "class_sessions",
  "attendance_marks", "quran_memorization_logs", "quran_evaluations", "payments", "payment_allocations",
  "receipt_counters", "level_settings", "level_tiers", "evaluation_grades", "evaluation_kind_settings",
  "home_revision_batches", "home_revision_links", "view_preferences", "saved_views", "dashboard_layouts",
  "display_preferences", "audit_log",
];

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

async function counts(eid: string) {
  const out: Record<string, number> = {};
  for (const table of TABLES) {
    const r = await db.query<{ n: number }>(`select count(*)::int as n from public.${table} where establishment_id = $1`, [eid]);
    out[table] = r.rows[0].n;
  }
  return out;
}

const idOf = (tag: string, base: string) => base.replace(UUID, (_m, a, _b, c) => `${a}${tag}${c}`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  const users = ["01", "02", "03", "04"].map((n) => `20000000-0000-4000-8000-0000000000${n}`);
  const all = [...users, ...["ee", "dd"].flatMap((t) => users.slice(1).map((u) => idOf(t, u)))];
  await db.exec(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ` +
      all.map((u, i) => `('${u}', 'u${i}@demo.local', 'x', now())`).join(", "),
  );
  const seed = readFileSync(resolve("supabase/seed-public.sql"), "utf8");
  const pedagogy = readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8");
  await db.exec(seed);
  await db.exec(pedagogy);
  for (const [tag, name] of [["ee", "Centre Jetable"], ["dd", "Centre Jetable 2"]]) {
    await db.exec(clone(seed, tag, name));
    await db.exec(clone(pedagogy, tag, name));
  }
}, 120000);

describe("permanent deletion of a centre", () => {
  const EST_E = idOf("ee", EST_A);
  const EST_D = idOf("dd", EST_A);
  const ADMIN_E = idOf("ee", ADMIN_A);

  it("builds a throwaway centre with real data in every area", async () => {
    const e = await counts(EST_E);
    for (const t of ["profiles", "guardians", "learners", "groups", "class_sessions", "attendance_marks",
      "quran_memorization_logs", "quran_evaluations", "payments", "payment_allocations", "level_tiers", "audit_log"]) {
      expect(e[t], t).toBeGreaterThan(0);
    }
  });

  it("refuses a wrong name, a centre director and an unknown centre", async () => {
    await expect(asUser(SUPER, `select public.hard_delete_establishment($1, $2)`, [EST_E, "centre jetable"])).rejects.toThrow(/confirm_name/);
    await expect(asUser(ADMIN_E, `select public.hard_delete_establishment($1, $2)`, [EST_E, "Centre Jetable"])).rejects.toThrow(/forbidden/);
    await expect(asUser(ADMIN_A, `select public.hard_delete_establishment($1, $2)`, [EST_E, "Centre Jetable"])).rejects.toThrow(/forbidden/);
    await expect(db.query(`select public.hard_delete_establishment($1, $2)`, ["10000000-0000-4000-8000-0000000000ff", "x"])).rejects.toThrow(/establishment_not_found/);
    expect((await counts(EST_E)).learners).toBeGreaterThan(0);
  });

  it("deletes everything of the centre (super admin), leaves the other centres untouched", async () => {
    const before = await counts(EST_A);
    const otherBefore = await counts(EST_D);
    const rows = await asUser<{ r: { counts: Record<string, number>; auth_user_ids: string[] } }>(
      SUPER,
      `select public.hard_delete_establishment($1, $2) as r`,
      [EST_E, "Centre Jetable"],
    );
    expect(rows[0].r.counts.learners).toBe(before.learners);
    expect(rows[0].r.auth_user_ids.sort()).toEqual(["02", "03", "04"].map((n) => idOf("ee", `20000000-0000-4000-8000-0000000000${n}`)).sort());
    expect((await db.query(`select 1 from establishments where id = $1`, [EST_E])).rows.length).toBe(0);
    const after = await counts(EST_E);
    for (const t of TABLES) expect(after[t], t).toBe(0);
    expect(await counts(EST_A)).toEqual(before);
    expect(await counts(EST_D)).toEqual(otherBefore);
    expect((await db.query(`select 1 from profiles where id = $1 and role = 'super_admin'`, [SUPER])).rows.length).toBe(1);
  });

  it("a plain DELETE FROM establishments (owner / SQL editor) also works", async () => {
    const before = await counts(EST_A);
    await db.query(`delete from establishments where id = $1`, [EST_D]);
    const after = await counts(EST_D);
    for (const t of TABLES) expect(after[t], t).toBe(0);
    expect(await counts(EST_A)).toEqual(before);
  });

  it("keeps auditing normal operations", async () => {
    const n = async () => (await db.query<{ n: number }>(`select count(*)::int as n from audit_log where establishment_id = $1`, [EST_A])).rows[0].n;
    const start = await n();
    await asUser(ADMIN_A, `update learners set notes = 'audit 1.0.13c' where id = '40000000-0000-4000-8000-000000000004'`);
    expect(await n()).toBe(start + 1);
    const last = await db.query<{ actor_id: string; entity: string }>(
      `select actor_id, entity from audit_log where establishment_id = $1 order by id desc limit 1`, [EST_A]);
    expect(last.rows[0]).toEqual({ actor_id: ADMIN_A, entity: "learner" });
  });
});

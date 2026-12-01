import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// 1.2.0 (lot B) — centre configuration, named fees, teacher attendance (RLS + fee trigger).
const EST = "10000000-0000-4000-8000-000000000001";
const ADMIN = "20000000-0000-4000-8000-000000000002";
const TEACHER = "20000000-0000-4000-8000-000000000003";
const U = ["01", "02", "03", "04"].map((n) => `20000000-0000-4000-8000-0000000000${n}`);
let db: PGlite;
let learnerId = "";

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: "authenticated" })]);
    await tx.query(`set local role authenticated`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const f of readdirSync(resolve("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", f), "utf8"));
  }
  await db.exec(
    `insert into auth.users (id, email, encrypted_password) values ` +
      U.map((u, i) => `('${u}', 'u${i}@demo.local', 'x')`).join(", "),
  );
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  const rows = await db.query<{ id: string }>(
    `select id from learners where establishment_id = $1 and billing_mode = 'individual' limit 1`,
    [EST],
  );
  learnerId = rows.rows[0].id;
}, 120000);

describe("centre configuration (lot B)", () => {
  it("gives a centre without fees the four example tariffs", async () => {
    const rows = await asUser<{ label_fr: string; amount: number }>(
      ADMIN,
      `select label_fr, amount_mad::float as amount from fee_tiers where establishment_id = $1 order by sort_order, label_fr`,
      [EST],
    );
    expect(rows).toEqual([
      { label_fr: "Standard", amount: 100 },
      { label_fr: "Familial", amount: 75 },
      { label_fr: "Symbolique", amount: 50 },
      { label_fr: "Gratuit", amount: 0 },
    ]);
  });

  it("auto-confirms every new account (trigger auto_confirm_email)", async () => {
    const rows = await db.query<{ ok: boolean }>(`select bool_and(email_confirmed_at is not null) as ok from auth.users`);
    expect(rows.rows[0].ok).toBe(true);
  });

  it("defaults the revision delay to 30 days and lets the director change it", async () => {
    await asUser(ADMIN, `insert into center_config (establishment_id, rest_weekdays) values ($1, '{0}') on conflict (establishment_id) do nothing`, [EST]);
    expect(await asUser<{ days: number }>(ADMIN, `select revision_delay_days as days from center_config where establishment_id = $1`, [EST])).toEqual([
      { days: 30 },
    ]);
    await asUser(ADMIN, `update center_config set revision_delay_days = 14 where establishment_id = $1`, [EST]);
    expect(await asUser(TEACHER, `select revision_delay_days as days from center_config where establishment_id = $1`, [EST])).toEqual([{ days: 14 }]);
    await asUser(TEACHER, `update center_config set revision_delay_days = 7 where establishment_id = $1`, [EST]);
    expect(await asUser(ADMIN, `select revision_delay_days as days from center_config where establishment_id = $1`, [EST])).toEqual([{ days: 14 }]);
    await asUser(ADMIN, `delete from center_config where establishment_id = $1`, [EST]);
  });

  it("director writes rest days, dates, frequencies; teacher only reads", async () => {
    await asUser(ADMIN, `insert into center_config (establishment_id, rest_weekdays) values ($1, '{0,5}')`, [EST]);
    await asUser(ADMIN, `insert into center_rest_dates (establishment_id, on_date, label) values ($1, '2026-11-18', 'Fête')`, [EST]);
    await asUser(ADMIN, `insert into schedule_frequencies (establishment_id, teacher_id, per_week) values ($1, $2, 3)`, [EST, TEACHER]);
    expect(await asUser(TEACHER, `select rest_weekdays from center_config`)).toEqual([{ rest_weekdays: [0, 5] }]);
    await expect(asUser(TEACHER, `insert into center_rest_dates (establishment_id, on_date) values ($1, '2026-12-01')`, [EST])).rejects.toThrow();
  });

  it("a named fee fills the learner's monthly fee, and follows a later change of amount", async () => {
    const [tier] = await asUser<{ id: string }>(
      ADMIN,
      `insert into fee_tiers (establishment_id, label_fr, label_ar, amount_mad) values ($1, 'Familial', 'عائلي', 75) returning id`,
      [EST],
    );
    await asUser(ADMIN, `update learners set fee_tier_id = $2 where id = $1`, [learnerId, tier.id]);
    expect((await db.query(`select monthly_fee_mad::float as fee from learners where id = $1`, [learnerId])).rows).toEqual([{ fee: 75 }]);
    await asUser(ADMIN, `update fee_tiers set amount_mad = 80 where id = $1`, [tier.id]);
    expect((await db.query(`select monthly_fee_mad::float as fee from learners where id = $1`, [learnerId])).rows).toEqual([{ fee: 80 }]);
    await asUser(ADMIN, `delete from fee_tiers where id = $1`, [tier.id]);
    expect((await db.query(`select fee_tier_id, monthly_fee_mad::float as fee from learners where id = $1`, [learnerId])).rows).toEqual([
      { fee_tier_id: null, fee: 80 },
    ]);
  });

  it("director marks a teacher present or absent; the teacher cannot", async () => {
    await asUser(ADMIN, `insert into teacher_attendance (establishment_id, teacher_id, on_date, present) values ($1, $2, '2026-11-13', true)`, [EST, TEACHER]);
    expect(await asUser(TEACHER, `select present from teacher_attendance`)).toEqual([{ present: true }]);
    await expect(
      asUser(TEACHER, `insert into teacher_attendance (establishment_id, teacher_id, on_date, present) values ($1, $2, '2026-11-14', true)`, [EST, TEACHER]),
    ).rejects.toThrow();
  });
});

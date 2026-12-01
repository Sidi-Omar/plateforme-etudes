import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyPassword } from "../src/lib/auth/passwords.ts";
import { DEMO_PASSWORD } from "../src/lib/mode.ts";
import { applySimulation, DEMO_HOME_TOKEN, HOME_REVISION_COUNT, PORTAL_LOGINS, reportText, resetSimulation } from "../src/simulation/apply.ts";
import { buildSimulationPlan, summarize, toSixteenths, weekdayOf } from "../src/simulation/plan.ts";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const SECRET = "simulation-test-secret";

let db: PGlite;
const plan = buildSimulationPlan();

const queryable = {
  query: async (sql: string, params?: unknown[]) => (await db.query(sql, params)).rows as Record<string, unknown>[],
};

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
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('${ADMIN}', 'admin@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000003', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  await db.query(`update learners set notes = 'hors-simulation' where id = $1`, [YOUSSEF]);
  await applySimulation(queryable, { password: SECRET, plan });
}, 180000);

describe("simulation database", () => {
  it("keeps a second run idempotent and a reset limited to marked rows", async () => {
    const before = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations e
       join learners l on l.id = e.learner_id where l.notes = 'simulation'`,
    );
    expect(Number(before.rows[0].n)).toBe(plan.evaluations.length + plan.exams.length + HOME_REVISION_COUNT);
    const again = await applySimulation(queryable, { password: SECRET, plan });
    expect(again.seeded).toBe(false);
    const same = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations e
       join learners l on l.id = e.learner_id where l.notes = 'simulation'`,
    );
    expect(same.rows[0].n).toBe(before.rows[0].n);
    await applySimulation(queryable, { reset: true, password: SECRET, plan });
    const restored = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations e
       join learners l on l.id = e.learner_id where l.notes = 'simulation'`,
    );
    expect(Number(restored.rows[0].n)).toBe(plan.evaluations.length + plan.exams.length + HOME_REVISION_COUNT);
    const kept = await db.query<{ notes: string }>(`select notes from learners where id = $1`, [YOUSSEF]);
    expect(kept.rows[0].notes).toBe("hors-simulation");
    const demoEvals = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations where learner_id = $1`,
      [YOUSSEF],
    );
    expect(Number(demoEvals.rows[0].n)).toBeGreaterThan(0);
  });

  it("shows each teacher only the learners of their own halaqat", async () => {
    for (const teacher of plan.teachers) {
      const visible = await asUser<{ id: string }>(teacher.id, `select id::text from learners order by id`);
      const owned = await db.query<{ id: string }>(
        `select gm.learner_id::text as id
         from group_members gm
         join groups g on g.id = gm.group_id
         where g.teacher_id = $1 and gm.left_on is null
         order by gm.learner_id`,
        [teacher.id],
      );
      expect(visible.map((row) => row.id).sort()).toEqual(owned.rows.map((row) => row.id).sort());
      expect(visible.some((row) => row.id === YOUSSEF)).toBe(false);
      const foreignSessions = await asUser<{ n: string }>(
        teacher.id,
        `select count(*)::text as n
         from class_sessions s
         join groups g on g.id = s.group_id
         where g.teacher_id is distinct from $1`,
        [teacher.id],
      );
      expect(foreignSessions[0].n).toBe("0");
    }
  });

  it("keeps history with the learner after a halaqa change", async () => {
    const moved = plan.memberships.filter((membership) => membership.leftOn !== null);
    expect(moved).toHaveLength(3);
    for (const previous of moved) {
      const next = plan.memberships.find((membership) => membership.learnerId === previous.learnerId && membership.leftOn === null);
      const oldTeacher = plan.groups.find((group) => group.id === previous.groupId)?.teacherId;
      const newTeacher = plan.groups.find((group) => group.id === next?.groupId)?.teacherId;
      expect(oldTeacher).toBeTruthy();
      expect(newTeacher).toBeTruthy();
      expect(oldTeacher).not.toBe(newTeacher);
      const hidden = await asUser<{ n: string }>(
        oldTeacher!,
        `select count(*)::text as n from quran_evaluations where learner_id = $1`,
        [previous.learnerId],
      );
      const shown = await asUser<{ n: string; first: string }>(
        newTeacher!,
        `select count(*)::text as n, min(evaluated_on)::text as first from quran_evaluations where learner_id = $1`,
        [previous.learnerId],
      );
      expect(hidden[0].n).toBe("0");
      expect(Number(shown[0].n)).toBeGreaterThan(0);
      expect(shown[0].first < (previous.leftOn ?? "9999")).toBe(true);
    }
  });

  it("stores portions inside the mushaf and a usable monthly halaqa report", async () => {
    const overflow = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations e
       join learners l on l.id = e.learner_id
       where l.notes = 'simulation'
         and (
           (e.unit_denominator = 8 and (e.unit_start < 1 or e.unit_end > 480))
           or (e.unit_denominator = 16 and (e.unit_start < 1 or e.unit_end > 960))
         )`,
    );
    expect(overflow.rows[0].n).toBe("0");
    const friday = plan.groups.find((group) => group.weekdays.includes(5));
    const fridays = await db.query<{ group_id: string; session_date: string }>(
      `select s.group_id::text, s.session_date::text
       from class_sessions s
       join groups g on g.id = s.group_id
       where g.id::text like '71000003-%' and extract(dow from s.session_date) = 5`,
    );
    expect(fridays.rows.length).toBeGreaterThan(0);
    expect(fridays.rows.every((row) => row.group_id === friday?.id)).toBe(true);
    const group = plan.groups[0];
    const report = await asUser<{ id: string; sessions: string; recited: string }>(
      ADMIN,
      `select l.id::text,
              (select count(*) from class_sessions s
                where s.group_id = $1 and s.session_date between '2026-10-01' and '2026-10-23')::text as sessions,
              (select count(*) from quran_evaluations e
                where e.learner_id = l.id and e.evaluated_on between '2026-10-01' and '2026-10-23')::text as recited
       from group_members gm
       join learners l on l.id = gm.learner_id
       where gm.group_id = $1 and gm.left_on is null
       order by l.full_name_ar`,
      [group.id],
    );
    expect(report.length).toBeGreaterThan(0);
    expect(report.every((row) => Number(row.sessions) > 0)).toBe(true);
    expect(report.some((row) => Number(row.recited) > 0)).toBe(true);
    const stored = await db.query<{ kind: string; unit_denominator: number; unit_start: number; unit_end: number; value: number; on: string; learner_id: string }>(
      `select e.learner_id::text, e.kind, e.unit_denominator, e.unit_start, e.unit_end, g.value, e.evaluated_on::text as on
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       join learners l on l.id = e.learner_id
       where l.notes = 'simulation' and e.kind = 'new'
       order by e.learner_id, e.evaluated_on, e.unit_start`,
    );
    let learner = "";
    let previous: { start: number; end: number; value: number } | null = null;
    for (const row of stored.rows) {
      if (row.learner_id !== learner) {
        learner = row.learner_id;
        previous = null;
      }
      const span = toSixteenths({ denominator: Number(row.unit_denominator) === 16 ? 16 : 8, start: Number(row.unit_start), end: Number(row.unit_end) });
      if (previous) {
        if (Number(previous.value) === 1) expect(span.start).toBe(previous.start);
        else expect(span.start).toBe(previous.end + 1);
      }
      previous = { start: span.start, end: span.end, value: Number(row.value) };
    }
    expect(weekdayOf("2026-10-23")).toBe(5);
  });

  it("stores passed exams, failed exams, and leaves learners eligible", async () => {
    const exams = await db.query<{ value: number }>(
      `select g.value
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       join learners l on l.id = e.learner_id
       where l.notes = 'simulation' and e.kind = 'exam'`,
    );
    expect(exams.rows.length).toBe(plan.exams.length);
    expect(exams.rows.some((row) => Number(row.value) >= 4)).toBe(true);
    expect(exams.rows.some((row) => Number(row.value) < 4)).toBe(true);
    expect(summarize(plan).eligible).toBeGreaterThan(0);
  });

  it("stores a password hash that is not the secret itself", async () => {
    const row = await db.query<{ encrypted_password: string }>(
      `select encrypted_password from auth.users where email = 'sim.youssef@demo.local'`,
    );
    expect(row.rows[0].encrypted_password).not.toContain(SECRET);
    expect(verifyPassword(SECRET, row.rows[0].encrypted_password)).toBe(true);
    expect(readFileSync(resolve("scripts/seed-simulation.ts"), "utf8")).not.toMatch(/console\.log\([^)]*DEMO_PASSWORD/);
    expect(summarize(plan).recitations).toBe(plan.evaluations.length);
    expect(reportText(summarize(plan), true)).not.toContain(DEMO_PASSWORD);
    expect(reportText(summarize(plan), true)).not.toContain(SECRET);
    expect(reportText(summarize(plan), false)).toContain("sim.parent1@demo.local");
    expect(reportText(summarize(plan), true)).toContain(DEMO_HOME_TOKEN);
    expect(DEMO_HOME_TOKEN).toHaveLength(64);
  });

  it("opens three parent logins and two adult logins, isolated from each other", async () => {
    const emails = await db.query<{ email: string }>(
      `select email from auth.users where email like 'sim.parent%@demo.local' or email like 'sim.adult%@demo.local' order by email`,
    );
    expect(emails.rows.map((row) => row.email)).toEqual([
      "sim.adult1@demo.local",
      "sim.adult2@demo.local",
      "sim.parent1@demo.local",
      "sim.parent2@demo.local",
      "sim.parent3@demo.local",
    ]);
    const children = plan.learners.filter((learner) => learner.kind === "child");
    const adults = plan.learners.filter((learner) => learner.kind === "adult");
    const parent1 = PORTAL_LOGINS[0].id;
    const parent2 = PORTAL_LOGINS[1].id;
    const adult1 = PORTAL_LOGINS[3].id;
    const seenByParent = await asUser<{ id: string }>(parent1, `select id::text as id from learners order by id`);
    expect(seenByParent.map((row) => row.id).sort()).toEqual([children[0].id, children[1].id].sort());
    const seenByOther = await asUser<{ id: string }>(parent2, `select id::text as id from learners`);
    expect(seenByOther.map((row) => row.id)).toEqual([children[2].id]);
    const seenByAdult = await asUser<{ id: string }>(adult1, `select id::text as id from learners`);
    expect(seenByAdult.map((row) => row.id)).toEqual([adults[0].id]);
    const crossed = await asUser(adult1, `select id from learners where id = $1`, [adults[1].id]);
    expect(crossed).toEqual([]);
    await expect(
      asUser(parent1, `update learners set notes = 'non' where id = $1 returning id`, [children[0].id]),
    ).resolves.toEqual([]);
    const hash = await db.query<{ encrypted_password: string }>(
      `select encrypted_password from auth.users where email = 'sim.parent1@demo.local'`,
    );
    expect(hash.rows[0].encrypted_password).not.toContain(SECRET);
    expect(verifyPassword(SECRET, hash.rows[0].encrypted_password)).toBe(true);
  });

  it("opens the demo home link on the first learner and keeps ten home revisions", async () => {
    const open = await db.query<{ status: string; given_name: string; given_name_ar: string }>(
      `select status, given_name, given_name_ar from public.home_revision_lookup($1)`,
      [DEMO_HOME_TOKEN],
    );
    expect(open.rows[0]).toEqual({ status: "ok", given_name: "Adam", given_name_ar: "آدم" });
    const counts = await db.query<{ status: string; n: string }>(
      `select home_status as status, count(*)::text as n
       from quran_evaluations
       where declared_at_home and id::text like '7100000a-%'
       group by home_status
       order by home_status`,
    );
    expect(counts.rows).toEqual([
      { status: "confirmed", n: "3" },
      { status: "corrected", n: "1" },
      { status: "pending", n: "6" },
    ]);
    const again = await applySimulation(queryable, { password: SECRET, plan });
    expect(again.seeded).toBe(false);
    const same = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations where id::text like '7100000a-%'`,
    );
    expect(same.rows[0].n).toBe(String(HOME_REVISION_COUNT));
  });

  it("reset removes only the simulation marker", async () => {
    await resetSimulation(queryable);
    const left = await db.query<{ n: string }>(
      `select count(*)::text as n from learners where notes = 'simulation'`,
    );
    expect(left.rows[0].n).toBe("0");
    const youssef = await db.query<{ notes: string }>(`select notes from learners where id = $1`, [YOUSSEF]);
    expect(youssef.rows[0].notes).toBe("hors-simulation");
    await applySimulation(queryable, { password: SECRET, plan });
  });
});

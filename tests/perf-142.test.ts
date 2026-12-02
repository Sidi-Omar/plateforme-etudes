import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { SESSION_ABSENT_COUNT_SQL, SESSION_PRESENT_COUNT_SQL } from "../src/lib/core/presence";
import { CENTER_LIST_SQL, MONTH_CIRCLES_SQL } from "../src/lib/core/dashboard-sql";
import { clampPage, learnerOrder, learnerWhere, parseLearnerPageParams, type LearnerPageQuery } from "../src/lib/learner-page";
import { canReadCenter, pedagogyKey, pedagogyTag } from "../src/lib/center-cache";
import { applySimulation } from "../src/simulation/apply.ts";
import { buildSimulationPlan } from "../src/simulation/plan.ts";

const SUPER = "20000000-0000-4000-8000-000000000001";
const ADMIN = "20000000-0000-4000-8000-000000000002";
const TEACHER = "20000000-0000-4000-8000-000000000003";
const USERS = [SUPER, ADMIN, TEACHER];

/** 1.4.1 query of monthDashboard (four correlated sub-queries per circle), kept verbatim as the reference. */
const LEGACY_MONTH_CIRCLES_SQL = `select g.id, g.name, g.name_ar,
              (select count(*) from class_sessions s
                where s.group_id = g.id and s.cancelled_at is null
                  and s.session_date between $1::date and $2::date)::int as sessions,
              (select coalesce(sum(q.present), 0)::int from (
                 select (${SESSION_PRESENT_COUNT_SQL})::int as present
                 from class_sessions s
                 where s.group_id = g.id and s.cancelled_at is null
                   and s.session_date between $1::date and $2::date
               ) q) as presences,
              (select coalesce(sum(q.absent), 0)::int from (
                 select (${SESSION_ABSENT_COUNT_SQL})::int as absent
                 from class_sessions s
                 where s.group_id = g.id and s.cancelled_at is null
                   and s.session_date between $1::date and $2::date
               ) q) as absences,
              (select count(*) from quran_evaluations e join class_sessions s on s.id = e.session_id
                where s.group_id = g.id and s.cancelled_at is null and e.cancelled_at is null
                  and s.session_date between $1::date and $2::date)::int as recitations
       from groups g
       where g.active
       order by g.name`;

/** 1.4.1 query of listEstablishments (three sub-queries per centre). */
const LEGACY_CENTER_LIST_SQL = `select e.id, e.name, e.name_ar, e.city, e.phone, e.email, e.riwayah, e.active, e.logo_path, e.motto,
              (select count(*) from learners l where l.establishment_id = e.id and l.status = 'active') as learners,
              (select count(*) from profiles_directory d
                where d.establishment_id = e.id and d.role = 'center_admin' and d.active) as directors,
              (select count(*) from profiles_directory d
                where d.establishment_id = e.id and d.role = 'teacher' and d.active) as teachers
       from establishments e
       order by e.active desc, e.created_at desc`;

let db: PGlite;

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: "authenticated" })]);
    await tx.query(`set local role authenticated`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

const normal = (rows: Record<string, unknown>[]) =>
  rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value == null ? null : String(value)])));

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('${SUPER}', 'super@demo.local', 'x', now()),
      ('${ADMIN}', 'admin@demo.local', 'x', now()),
      ('${TEACHER}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  await applySimulation(
    { query: async (sql: string, params?: unknown[]) => (await db.query(sql, params)).rows as Record<string, unknown>[] },
    { password: "perf-142-secret", plan: buildSimulationPlan() },
  );
}, 240000);

describe("1.4.2 dashboard: grouped SQL gives exactly the 1.4.1 figures", () => {
  it("matches the per-circle counters (sessions, presences 1.3.1a, absences, recitations) for every month and role", async () => {
    const months = await db.query<{ m: string }>(
      `select distinct to_char(session_date, 'YYYY-MM') as m from class_sessions order by 1`,
    );
    expect(months.rows.length).toBeGreaterThan(0);
    let compared = 0;
    let presences = 0;
    for (const { m } of months.rows) {
      const [year, month] = m.split("-").map(Number);
      const from = `${m}-01`;
      const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
      for (const user of USERS) {
        const before = normal(await asUser(user, LEGACY_MONTH_CIRCLES_SQL, [from, to]));
        const after = normal(await asUser(user, MONTH_CIRCLES_SQL, [from, to]));
        expect(after).toEqual(before);
        compared += before.length;
        presences += before.reduce((sum, row) => sum + Number(row.presences), 0);
      }
    }
    console.info(`parity 1.4.2: ${months.rows.length} months x ${USERS.length} roles, ${compared} circle rows, ${presences} presences identical`);
    expect(compared).toBeGreaterThan(0);
    // The demo data really exercises the default-present rule (otherwise the comparison would be empty).
    expect(presences).toBeGreaterThan(0);
  });

  it("matches the centre list counters for every role", async () => {
    for (const user of USERS) {
      expect(normal(await asUser(user, CENTER_LIST_SQL))).toEqual(normal(await asUser(user, LEGACY_CENTER_LIST_SQL)));
    }
  });
});

/** Former client-side rule of the DataTable on /learners: status, active circle, text found in a shown cell. */
async function legacyFiltered(user: string, query: Pick<LearnerPageQuery, "q" | "status" | "group">) {
  const learners = await asUser<{ id: string; status: string; full_name: string | null; full_name_ar: string | null; phone: string | null }>(
    user,
    `select id, status::text as status, full_name, full_name_ar, phone from learners order by full_name_ar, id`,
  );
  const members = await asUser<{ learner_id: string; group_id: string; name: string | null; name_ar: string | null }>(
    user,
    `select gm.learner_id, gr.id as group_id, gr.name, gr.name_ar
     from group_members gm join groups gr on gr.id = gm.group_id where gm.left_on is null`,
  );
  const needle = query.q.toLowerCase();
  return learners
    .filter((row) => !query.status || row.status === query.status)
    .filter((row) => !query.group || members.some((m) => m.learner_id === row.id && m.group_id === query.group))
    .filter((row) => {
      if (!needle) return true;
      const groups = members.filter((m) => m.learner_id === row.id).flatMap((m) => [m.name ?? "", m.name_ar ?? ""]);
      return [row.full_name ?? "", row.full_name_ar ?? "", row.phone ?? "", ...groups].some((text) => text.toLowerCase().includes(needle));
    })
    .map((row) => row.id);
}

describe("1.4.2 /learners: server-side pagination", () => {
  it("pages in SQL (LIMIT/OFFSET + filtered COUNT) without losing or repeating a learner", async () => {
    const groups = await db.query<{ id: string; name: string }>(`select id, name from groups order by name limit 2`);
    const someName = await db.query<{ full_name_ar: string }>(`select full_name_ar from learners where full_name_ar is not null limit 1`);
    const needle = someName.rows[0].full_name_ar.slice(0, 2);
    const cases: Pick<LearnerPageQuery, "q" | "status" | "group">[] = [
      { q: "", status: null, group: null },
      { q: "", status: "active", group: null },
      { q: "", status: "withdrawn", group: null },
      { q: "", status: "active", group: groups.rows[0].id },
      { q: needle, status: null, group: null },
      { q: groups.rows[1].name.slice(0, 3), status: "active", group: null },
      { q: "100%_", status: null, group: null },
    ];
    for (const user of [ADMIN, TEACHER, SUPER]) {
      for (const filter of cases) {
        for (const size of [10, 25]) {
          const query: LearnerPageQuery = { ...filter, sortKey: null, sortDir: "asc", page: 0, size, locale: "ar" };
          const { where, params } = learnerWhere(query);
          const counted = await asUser<{ n: number }>(user, `select count(*)::int as n from learners l ${where}`, params);
          const total = Number(counted[0].n);
          const expected = await legacyFiltered(user, filter);
          expect(total).toBe(expected.length);
          const seen: string[] = [];
          const pages = Math.max(1, Math.ceil(total / size));
          for (let page = 0; page < pages; page += 1) {
            const rows = await asUser<{ id: string }>(
              user,
              `select l.id from learners l ${where} ${learnerOrder(query)} limit $${params.length + 1} offset $${params.length + 2}`,
              [...params, size, page * size],
            );
            expect(rows.length).toBeLessThanOrEqual(size);
            seen.push(...rows.map((row) => String(row.id)));
          }
          expect(seen).toEqual(expected);
        }
      }
    }
  });

  it("sorts the SQL keys and leaves computed columns to the page", async () => {
    expect(learnerOrder({ sortKey: "name", sortDir: "desc", locale: "fr" })).toContain("desc");
    expect(learnerOrder({ sortKey: "progress", sortDir: "asc", locale: "ar" })).toBeNull();
    const query: LearnerPageQuery = { q: "", status: null, group: null, sortKey: "enrollment", sortDir: "desc", page: 0, size: 50, locale: "ar" };
    const rows = await asUser<{ enrollment_date: string }>(ADMIN, `select l.enrollment_date::text from learners l ${learnerOrder(query)}`);
    const dates = rows.map((row) => row.enrollment_date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("reads the URL first and the saved view second", () => {
    const defaults = { filters: { status: "active" }, sortKey: "name", sortDir: "asc" as const, pageSize: 25 };
    expect(parseLearnerPageParams({}, defaults, "ar", ["name", "progress"])).toMatchObject({ status: "active", sortKey: "name", size: 25, page: 0 });
    expect(
      parseLearnerPageParams({ status: "all", sort: "progress", dir: "desc", size: "10", page: "3", q: "  أحمد " }, defaults, "ar", ["name", "progress"]),
    ).toMatchObject({ status: null, sortKey: "progress", sortDir: "desc", size: 10, page: 2, q: "أحمد" });
    expect(parseLearnerPageParams({ size: "999", page: "-4", group: "x'; drop", sort: "evil" }, defaults, "fr", ["name"])).toMatchObject({
      size: 25,
      page: 0,
      group: null,
      sortKey: null,
    });
    expect(clampPage(9, 30, 25)).toBe(1);
    expect(clampPage(0, 0, 25)).toBe(0);
  });
});

describe("1.4.2 stable-data cache", () => {
  it("never shares an entry or a read between two centres", () => {
    const a = "60000000-0000-4000-8000-000000000001";
    const b = "60000000-0000-4000-8000-000000000002";
    expect(pedagogyKey("grades", a)).not.toEqual(pedagogyKey("grades", b));
    expect(pedagogyTag(a)).not.toBe(pedagogyTag(b));
    expect(canReadCenter({ role: "center_admin", establishmentId: a }, a)).toBe(true);
    expect(canReadCenter({ role: "teacher", establishmentId: a }, b)).toBe(false);
    expect(canReadCenter({ role: "super_admin", establishmentId: null }, b)).toBe(true);
    expect(canReadCenter({ role: "teacher", establishmentId: a }, null)).toBe(false);
  });
});

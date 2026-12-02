/**
 * Local-only demo data for the « Avancement » view of the personal link (1.5.0).
 * Adds random but reproducible data for ONE learner over the last 30 days:
 *   - acquired hizbs before enrolment (if the learner has fewer than 12),
 *   - sessions of the learner's circle with attendance (present / late / absent),
 *   - revisions graded in class on acquired hizbs,
 *   - home revisions (1/4, 1/2 or 1 hizb) declared from the link.
 * Only inserts rows (plus acquired_hizbs on the learner); existing sessions and marks are kept.
 * Idempotent: does nothing if the learner already has rows tagged « seed-avancement ».
 * Stop the Next/PGlite server first (PGlite allows one process at a time).
 *
 *   ./box-demo.sh node --experimental-strip-types scripts/seed-avancement.ts ["Ahmed Benali"]
 */
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const TAG = "seed-avancement";
const name = process.argv[2] ?? "Ahmed Benali";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = rng(167);
const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];

function casablancaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
}
function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function weekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

async function main() {
  const db = new PGlite(process.env.SEED_PGLITE_DIR ?? resolve(process.cwd(), ".data/pglite"));
  try {
    const learner = (
      await db.query<{ id: string; establishment_id: string; acquired_hizbs: number | null; acquired_direction: string | null }>(
        `select id, establishment_id, acquired_hizbs, acquired_direction from public.learners
         where full_name = $1 or full_name_ar = $1 order by created_at limit 1`,
        [name],
      )
    ).rows[0];
    if (!learner) throw new Error(`Apprenant introuvable : ${name}`);
    const already = await db.query(`select 1 from public.quran_evaluations where learner_id = $1 and comment = $2 limit 1`, [learner.id, TAG]);
    if (already.rows.length) {
      console.log(`Rien à faire : ${name} a déjà les données ${TAG}.`);
      return;
    }
    const membership = (
      await db.query<{ group_id: string; teacher_id: string | null }>(
        `select gm.group_id, g.teacher_id from public.group_members gm join public.groups g on g.id = gm.group_id
         where gm.learner_id = $1 and gm.left_on is null order by gm.joined_on limit 1`,
        [learner.id],
      )
    ).rows[0];
    if (!membership) throw new Error(`${name} n'est dans aucun cercle actif.`);
    const grades = (
      await db.query<{ id: string; value: number }>(
        `select id, value from public.evaluation_grades where establishment_id = $1 and active order by value`,
        [learner.establishment_id],
      )
    ).rows;
    const homeGrade = grades.find((grade) => Number(grade.value) === 4) ?? grades[grades.length - 1];
    if (!grades.length || !homeGrade) throw new Error("Aucun barème de notes pour ce centre.");
    // Mostly good grades, some weaker ones, so the chart moves.
    const classGrade = () => {
      const roll = random();
      const wanted = roll < 0.45 ? 4 : roll < 0.75 ? 3 : roll < 0.92 ? 2 : 1;
      return grades.find((grade) => Number(grade.value) === wanted) ?? pick(grades);
    };

    const today = casablancaToday();
    const counts = { acquiredSet: 0, sessions: 0, marks: 0, classRevisions: 0, homeBatches: 0, homeRows: 0 };

    await db.transaction(async (tx) => {
      // 1. At least 12 hizbs acquired before enrolment, counted from the end of the Quran (60 → 49).
      let acquired = Number(learner.acquired_hizbs ?? 0);
      if (acquired < 12) {
        acquired = 12;
        await tx.query(`update public.learners set acquired_hizbs = 12, acquired_direction = 'desc' where id = $1`, [learner.id]);
        counts.acquiredSet = 12;
      }
      const direction = learner.acquired_direction === "asc" ? "asc" : "desc";
      const known = Array.from({ length: acquired }, (_, index) => (direction === "asc" ? index + 1 : 60 - index));
      // Revise only part of them, so some stay « à revoir » (due) on the map.
      const revisedPool = known.slice(0, Math.max(4, Math.ceil(known.length * 0.6)));

      // 2. Sessions of the circle on its usual weekdays (default Mon, Wed, Sat) for the last 30 days (rolling window, not the calendar month).
      const slotDays = (
        await tx.query<{ weekday: number }>(`select distinct weekday from public.group_slots where group_id = $1`, [membership.group_id])
      ).rows.map((row) => Number(row.weekday));
      const days = slotDays.length ? slotDays : [1, 3, 6];
      for (let offset = 29; offset >= 1; offset -= 1) {
        const date = addDays(today, -offset);
        if (!days.includes(weekday(date))) continue;
        const created = await tx.query<{ id: string }>(
          `insert into public.class_sessions (establishment_id, group_id, session_date, teacher_id) values ($1, $2, $3, $4)
           on conflict (group_id, session_date) do nothing returning id`,
          [learner.establishment_id, membership.group_id, date, membership.teacher_id],
        );
        if (created.rows.length) counts.sessions += 1;
        const sessionId =
          created.rows[0]?.id ??
          (await tx.query<{ id: string }>(`select id from public.class_sessions where group_id = $1 and session_date = $2`, [membership.group_id, date])).rows[0].id;
        const roll = random();
        const status = roll < 0.78 ? "present" : roll < 0.88 ? "late" : "absent";
        const mark = await tx.query(
          `insert into public.attendance_marks (establishment_id, session_id, learner_id, status) values ($1, $2, $3, $4::public.attendance_status)
           on conflict (session_id, learner_id) do nothing returning id`,
          [learner.establishment_id, sessionId, learner.id, status],
        );
        if (mark.rows.length) counts.marks += 1;
        if (status === "absent") continue;
        // One or two revisions per attended session, so the grade chart has enough points.
        const howMany = random() < 0.45 ? 2 : 1;
        for (let n = 0; n < howMany; n += 1) {
          const hizb = pick(revisedPool);
          await tx.query(
            `insert into public.quran_evaluations (establishment_id, learner_id, session_id, teacher_id, evaluated_on, kind,
               portion_mode, unit_denominator, unit_start, unit_end, grade_id, comment)
             values ($1, $2, $3, $4, $5, 'revision', 'athman', 8, $6, $7, $8, $9)`,
            [learner.establishment_id, learner.id, sessionId, membership.teacher_id, date, (hizb - 1) * 8 + 1, hizb * 8, classGrade().id, TAG],
          );
          counts.classRevisions += 1;
        }
      }

      // 3. Home revisions on about half of the days, by quarter, half or whole hizb, on any acquired hizb.
      for (let offset = 29; offset >= 0; offset -= 1) {
        if (random() < 0.5) continue;
        const date = addDays(today, -offset);
        await tx.query(
          `insert into public.home_revision_batches (learner_id, establishment_id, declared_on, note) values ($1, $2, $3, null)`,
          [learner.id, learner.establishment_id, date],
        );
        counts.homeBatches += 1;
        const size = pick([2, 4, 8]);
        const portions = 1 + Math.floor(random() * 3);
        const used = new Set<number>();
        for (let n = 0; n < portions; n += 1) {
          const hizb = pick(known);
          const slot = Math.floor(random() * (8 / size));
          const start = (hizb - 1) * 8 + slot * size + 1;
          if (used.has(start)) continue;
          used.add(start);
          await tx.query(
            `insert into public.quran_evaluations (establishment_id, learner_id, session_id, teacher_id, evaluated_on, kind,
               portion_mode, unit_denominator, unit_start, unit_end, grade_id, comment, declared_at_home, home_status)
             values ($1, $2, null, null, $3, 'revision', 'athman', 8, $4, $5, $6, $7, true, $8)`,
            [learner.establishment_id, learner.id, date, start, start + size - 1, homeGrade.id, TAG, random() < 0.3 ? "confirmed" : "pending"],
          );
          counts.homeRows += 1;
        }
      }
    });

    console.log(`OK : données d'avancement ajoutées pour ${name}.`);
    console.log(JSON.stringify(counts));
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

/**
 * Local-only statistics seed inside centre C1 (on top of seed-c1.ts).
 * Adds: teacher PRF2, 2 new circles, 13 new learners, 15 past sessions (20 Oct – 8 Nov 2026),
 * recitations (1/4, 1/8, 1/16, isolated parts, several per session), revisions,
 * attendance (present without recitation, absent, late, and "à confirmer" = no mark).
 * Never modifies or deletes existing rows (APR1, APR2, C1-Cercle stay as they are).
 * Stop the Next/PGlite server before running.
 * Idempotent: skips if PRF2 already exists.
 */
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword } from "../src/lib/auth/passwords.ts";
import { DEMO_PASSWORD } from "../src/lib/mode.ts";

type Pace = 4 | 8 | 16;
type Tx = { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> };

const C1_EST = "c1000000-0000-4000-8000-000000000001";
const C1_TEACHER = "c1000000-0000-4000-8000-000000000010";
const C1_GROUP = "c1000000-0000-4000-8000-000000000020";
const PRF2 = "c1000000-0000-4000-8000-000000000110";
const PRF2_EMAIL = "prf2@demo.local";
const GROUP_ATFAL = "c1000000-0000-4000-8000-000000000121";
const GROUP_MURAJAA = "c1000000-0000-4000-8000-000000000122";
const JOINED = "2026-10-01";

const uuid = (block: string, n: number) => `c1000000-0000-4000-8${block}-${String(n).padStart(12, "0")}`;

type LearnerSeed = {
  key: string;
  fr: string;
  ar: string;
  gender: "male" | "female";
  kind: "child" | "adult";
  birth: string;
  pace: Pace;
  /** Pace used from the 3rd session on (capacity changed). */
  laterPace?: Pace;
  /** First hizb worked in the sessions; memorization goes downward (60 → 1). */
  hizb: number;
  /** Hizbs already known at enrollment (recorded once, without a session). */
  known: number[];
  /** Guardian for a child (required by the schema). */
  parent?: [string, string];
};

type CircleSeed = {
  key: "c1" | "atfal" | "murajaa";
  name: string;
  nameAr: string;
  teacher: "prf1" | "prf2";
  slots: { weekday: number; start: string; end: string }[];
  dates: string[];
  learners: LearnerSeed[];
  /** One code string per session: one letter per learner (same order).
   *  R = recitation · D = two recitations · V = recitation + revision · I = isolated parts
   *  P = present, no recitation · A = absent · L = late + recitation · E = excused · ? = to confirm (no mark) */
  plan: string[];
};

const CIRCLES: CircleSeed[] = [
  {
    key: "c1",
    name: "C1-Cercle",
    nameAr: "C1-Cercle",
    teacher: "prf1",
    slots: [],
    dates: ["2026-10-21", "2026-10-28", "2026-11-01", "2026-11-04", "2026-11-08"],
    learners: [
      { key: "yassine", fr: "Yassine El Amrani", ar: "ياسين العمراني", gender: "male", kind: "adult", birth: "2001-03-14", pace: 4, hizb: 58, known: [60, 59] },
      { key: "salma", fr: "Salma Bennani", ar: "سلمى بناني", gender: "female", kind: "adult", birth: "1998-07-02", pace: 8, hizb: 55, known: [60, 59, 58, 57, 56] },
      { key: "hamza", fr: "Hamza Tazi", ar: "حمزة التازي", gender: "male", kind: "adult", birth: "2004-11-20", pace: 16, laterPace: 8, hizb: 60, known: [] },
    ],
    plan: ["RVI", "DRA", "VPR", "RAI", "P??"],
  },
  {
    key: "atfal",
    name: "C1-Atfal",
    nameAr: "حلقة الأطفال C1",
    teacher: "prf1",
    slots: [
      { weekday: 3, start: "17:00", end: "18:30" },
      { weekday: 6, start: "10:00", end: "11:30" },
    ],
    dates: ["2026-10-22", "2026-10-25", "2026-10-29", "2026-11-01", "2026-11-05"],
    learners: [
      { key: "adam", parent: ["Karim Idrissi", "كريم الإدريسي"], fr: "Adam Idrissi", ar: "آدم الإدريسي", gender: "male", kind: "child", birth: "2016-05-09", pace: 16, hizb: 60, known: [] },
      { key: "imane", parent: ["Fatima Alaoui", "فاطمة العلوي"], fr: "Imane Alaoui", ar: "إيمان العلوي", gender: "female", kind: "child", birth: "2015-02-17", pace: 8, hizb: 59, known: [60] },
      { key: "ayoub", parent: ["Rachid Chraibi", "رشيد الشرايبي"], fr: "Ayoub Chraibi", ar: "أيوب الشرايبي", gender: "male", kind: "child", birth: "2017-09-30", pace: 16, hizb: 60, known: [] },
      { key: "nour", parent: ["Leila El Fassi", "ليلى الفاسي"], fr: "Nour El Fassi", ar: "نور الفاسي", gender: "female", kind: "child", birth: "2014-12-01", pace: 4, hizb: 57, known: [60, 59, 58] },
      { key: "rayan", parent: ["Driss Berrada", "إدريس برادة"], fr: "Rayan Berrada", ar: "ريان برادة", gender: "male", kind: "child", birth: "2016-08-23", pace: 16, laterPace: 8, hizb: 60, known: [] },
    ],
    plan: ["RRARR", "IRRDA", "RLPVR", "ARRRI", "RP?A?"],
  },
  {
    key: "murajaa",
    name: "C1-Murajaa",
    nameAr: "حلقة المراجعة C1",
    teacher: "prf2",
    slots: [
      { weekday: 2, start: "19:00", end: "20:30" },
      { weekday: 0, start: "09:00", end: "10:30" },
    ],
    dates: ["2026-10-21", "2026-10-28", "2026-11-01", "2026-11-04", "2026-11-08"],
    learners: [
      { key: "abdellah", fr: "Abdellah Ouazzani", ar: "عبد الله الوزاني", gender: "male", kind: "adult", birth: "1985-01-11", pace: 4, hizb: 50, known: [60, 59, 58, 57, 56, 55, 54, 53, 52, 51] },
      { key: "khadija", fr: "Khadija Lahlou", ar: "خديجة لحلو", gender: "female", kind: "adult", birth: "1990-06-05", pace: 8, hizb: 53, known: [60, 59, 58, 57, 56, 55, 54] },
      { key: "mehdi", fr: "Mehdi Sqalli", ar: "مهدي السقلي", gender: "male", kind: "adult", birth: "1979-10-27", pace: 4, hizb: 45, known: [60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 50, 49, 48, 47, 46] },
      { key: "zineb", fr: "Zineb Kettani", ar: "زينب الكتاني", gender: "female", kind: "adult", birth: "1995-04-18", pace: 16, laterPace: 8, hizb: 57, known: [60, 59, 58] },
      { key: "othmane", fr: "Othmane Benjelloun", ar: "عثمان بنجلون", gender: "male", kind: "adult", birth: "2000-02-29", pace: 8, hizb: 56, known: [60, 59, 58, 57] },
    ],
    plan: ["VVRAD", "RVEVR", "DAVRI", "VRRPV", "R?P?A"],
  },
];

/** Grades cycle per recitation, mostly validating; value 1 (À refaire) appears now and then. */
const GRADE_CYCLE = [5, 4, 3, 4, 5, 2, 4, 1, 5, 3, 4, 4];

class Cursor {
  pace: Pace;
  hizb: number;
  local = 1;
  hole: number | null = null;
  constructor(pace: Pace, hizb: number) {
    this.pace = pace;
    this.hizb = hizb;
  }
  private roll() {
    if (this.local > this.pace && this.hole == null) {
      this.hizb = Math.max(1, this.hizb - 1);
      this.local = 1;
      if (this.nextPace) {
        this.pace = this.nextPace;
        this.nextPace = undefined;
      }
    }
  }
  nextPace?: Pace;
  /** One contiguous part (or the pending hole first). */
  take(): { hizb: number; denom: Pace; parts: number[] } {
    if (this.hole != null) {
      const part = this.hole;
      this.hole = null;
      const out = { hizb: this.hizb, denom: this.pace, parts: [part] };
      this.roll();
      return out;
    }
    const out = { hizb: this.hizb, denom: this.pace, parts: [this.local] };
    this.local += 1;
    this.roll();
    return out;
  }
  /** Two parts with a gap, e.g. 3 and 5 of the hizb; the gap (4) is recited later. */
  isolated(): { hizb: number; denom: Pace; parts: number[] } {
    if (this.hole == null && this.local + 2 <= this.pace) {
      const out = { hizb: this.hizb, denom: this.pace, parts: [this.local, this.local + 2] };
      this.hole = this.local + 1;
      this.local += 3;
      return out;
    }
    return this.take();
  }
}

async function main() {
  const dataDir = resolve(process.cwd(), ".data/pglite");
  const db = new PGlite(dataDir);
  try {
    const ready = await db.query<{ name: string | null }>(`select to_regclass('public.schema_meta') as name`);
    if (!ready.rows[0]?.name) throw new Error("Base de démo absente. Lancez npm run dev une fois, puis relancez.");

    const est = await db.query<{ id: string }>(
      `select id from establishments where id = $1 or lower(name) = 'c1' order by (id = $1) desc limit 1`,
      [C1_EST],
    );
    if (!est.rows.length) throw new Error("Centre C1 absent. Lancez d'abord scripts/seed-c1.ts.");
    const estId = est.rows[0].id;

    const done = await db.query(`select 1 from profiles where id = $1`, [PRF2]);
    if (done.rows.length) {
      console.log("Statistiques C1 déjà présentes — rien à écrire.");
      await report(db, estId);
      return;
    }
    const emailTaken = await db.query(`select 1 from auth.users where lower(email) = $1`, [PRF2_EMAIL]);
    if (emailTaken.rows.length) throw new Error(`${PRF2_EMAIL} existe déjà avec un autre identifiant. Rien n'a été écrit.`);

    const prf1 = await db.query<{ id: string }>(
      `select p.id from profiles p join auth.users u on u.id = p.id
       where p.establishment_id = $1 and p.role = 'teacher' and (p.id = $2 or lower(u.email) = 'prf1@demo.local')
       order by (p.id = $2) desc limit 1`,
      [estId, C1_TEACHER],
    );
    if (!prf1.rows.length) throw new Error("Professeur PRF1 absent dans C1. Rien n'a été écrit.");
    const prf1Id = prf1.rows[0].id;
    const c1Group = await db.query<{ id: string }>(
      `select id from groups where establishment_id = $1 and (id = $2 or name = 'C1-Cercle') order by (id = $2) desc limit 1`,
      [estId, C1_GROUP],
    );
    if (!c1Group.rows.length) throw new Error("Cercle C1-Cercle absent. Rien n'a été écrit.");

    const grades = await db.query<{ id: string; value: number }>(
      `select id, value from evaluation_grades where establishment_id = $1 and active`,
      [estId],
    );
    const gradeByValue = new Map(grades.rows.map((g) => [Number(g.value), g.id]));
    for (const v of [1, 2, 3, 4, 5]) if (!gradeByValue.has(v)) throw new Error("Barème C1 incomplet. Rien n'a été écrit.");

    const counts = { sessions: 0, skippedSessions: 0, recitations: 0, revisions: 0, known: 0, marks: 0, toConfirm: 0 };
    const hash = hashPassword(DEMO_PASSWORD);

    await db.transaction(async (tx: Tx) => {
      await tx.query(
        `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, $3, now())`,
        [PRF2, PRF2_EMAIL, hash],
      );
      await tx.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar) values ($1, $2, 'teacher', 'PRF2', 'PRF2')`,
        [PRF2, estId],
      );

      let gradeTurn = 0;
      const grade = () => gradeByValue.get(GRADE_CYCLE[gradeTurn++ % GRADE_CYCLE.length])!;
      let learnerN = 0;
      let sessionN = 0;
      let evalN = 0;

      for (const circle of CIRCLES) {
        const teacherId = circle.teacher === "prf1" ? prf1Id : PRF2;
        let groupId: string;
        if (circle.key === "c1") {
          groupId = c1Group.rows[0].id;
        } else {
          groupId = circle.key === "atfal" ? GROUP_ATFAL : GROUP_MURAJAA;
          await tx.query(
            `insert into groups (id, establishment_id, name, name_ar, level, teacher_id, gender_restriction)
             values ($1, $2, $3, $4, 'test', $5, 'mixed'::public.group_gender)`,
            [groupId, estId, circle.name, circle.nameAr, teacherId],
          );
          for (const slot of circle.slots) {
            await tx.query(`insert into group_slots (group_id, weekday, start_time, end_time) values ($1, $2, $3, $4)`, [
              groupId,
              slot.weekday,
              slot.start,
              slot.end,
            ]);
          }
        }

        const cursors: Cursor[] = [];
        const ids: string[] = [];
        for (const l of circle.learners) {
          learnerN += 1;
          const id = uuid("200", learnerN);
          ids.push(id);
          const lastPace = l.laterPace ?? l.pace;
          let guardianId: string | null = null;
          if (l.kind === "child") {
            guardianId = uuid("600", learnerN);
            const [gFr, gAr] = l.parent ?? [`Parent ${l.fr}`, `ولي ${l.ar}`];
            await tx.query(
              `insert into guardians (id, establishment_id, full_name, full_name_ar, phone, notes)
               values ($1, $2, $3, $4, $5, 'Jeu de test statistiques (seed-stats)')`,
              [guardianId, estId, gFr, gAr, `06000001${String(learnerN).padStart(2, "0")}`],
            );
          }
          await tx.query(
            `insert into learners (
               id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date,
               pace_denominator, enrollment_date, status, billing_mode, monthly_fee_mad, guardian_consent, guardian_consent_at, notes
             ) values (
               $1, $2, $3::public.learner_kind, $12, $4, $5, $6::public.gender, $7,
               $8, $9, 'active', 'individual', 0, $10, $11, 'Jeu de test statistiques (seed-stats)'
             )`,
            [id, estId, l.kind, l.fr, l.ar, l.gender, l.birth, lastPace, JOINED, l.kind === "child", l.kind === "child" ? JOINED : null, guardianId],
          );
          await tx.query(
            `insert into group_members (id, group_id, learner_id, joined_on, left_on) values ($1, $2, $3, $4, null)`,
            [uuid("300", learnerN), groupId, id, JOINED],
          );
          for (const hizb of l.known) {
            evalN += 1;
            counts.known += 1;
            await tx.query(
              `insert into quran_evaluations (id, learner_id, session_id, evaluated_on, kind, portion_mode,
                 unit_denominator, unit_start, unit_end, unit_parts, grade_id, comment, teacher_id)
               values ($1, $2, null, $3, 'new', 'athman', 8, $4, $5, null, $6, 'Acquis à l''inscription', $7)`,
              [uuid("500", evalN), id, JOINED, (hizb - 1) * 8 + 1, hizb * 8, gradeByValue.get(4), teacherId],
            );
          }
          cursors.push(new Cursor(l.pace, l.hizb));
        }

        for (let s = 0; s < circle.dates.length; s++) {
          const date = circle.dates[s];
          sessionN += 1;
          const inserted = await tx.query<{ id: string }>(
            `insert into class_sessions (id, group_id, session_date, teacher_id) values ($1, $2, $3, $4)
             on conflict (group_id, session_date) do nothing returning id`,
            [uuid("400", sessionN), groupId, date, teacherId],
          );
          if (!inserted.rows.length) {
            counts.skippedSessions += 1; // a session already exists that day: left untouched
            continue;
          }
          counts.sessions += 1;
          const sessionId = inserted.rows[0].id;
          const codes = circle.plan[s] ?? "";
          for (let i = 0; i < circle.learners.length; i++) {
            const code = codes[i] ?? "?";
            const l = circle.learners[i];
            const cursor = cursors[i];
            if (s === 2 && l.laterPace) cursor.nextPace = l.laterPace;
            const addNew = async (portion: { hizb: number; denom: Pace; parts: number[] }) => {
              evalN += 1;
              counts.recitations += 1;
              const abs = portion.parts.map((p) => (portion.hizb - 1) * portion.denom + p);
              await tx.query(
                `insert into quran_evaluations (id, learner_id, session_id, evaluated_on, kind, portion_mode,
                   unit_denominator, unit_start, unit_end, unit_parts, grade_id, comment, teacher_id)
                 values ($1, $2, $3, $4, 'new', 'athman', $5, $6, $7, $8, $9, null, $10)`,
                [uuid("500", evalN), ids[i], sessionId, date, portion.denom, abs[0], abs[abs.length - 1], abs, grade(), teacherId],
              );
            };
            const addRevision = async () => {
              const pool = l.known.length ? l.known : [Math.min(60, cursor.hizb + 1)];
              const hizb = pool[(s + i) % pool.length];
              evalN += 1;
              counts.revisions += 1;
              await tx.query(
                `insert into quran_evaluations (id, learner_id, session_id, evaluated_on, kind, portion_mode,
                   unit_denominator, unit_start, unit_end, unit_parts, grade_id, comment, teacher_id)
                 values ($1, $2, $3, $4, 'revision', 'athman', 8, $5, $6, null, $7, null, $8)`,
                [uuid("500", evalN), ids[i], sessionId, date, (hizb - 1) * 8 + 1, hizb * 8, grade(), teacherId],
              );
            };
            let status: string | null = null;
            switch (code) {
              case "R": await addNew(cursor.take()); status = "present"; break;
              case "L": await addNew(cursor.take()); status = "late"; break;
              case "D": await addNew(cursor.take()); await addNew(cursor.take()); status = "present"; break;
              case "I": await addNew(cursor.isolated()); status = "present"; break;
              case "V": await addNew(cursor.take()); await addRevision(); status = "present"; break;
              case "P": status = "present"; break;
              case "A": status = "absent"; break;
              case "E": status = "excused"; break;
              default: counts.toConfirm += 1;
            }
            if (status) {
              counts.marks += 1;
              await tx.query(
                `insert into attendance_marks (session_id, learner_id, status) values ($1, $2, $3::public.attendance_status)`,
                [sessionId, ids[i], status],
              );
            }
          }
        }
        // Current cut = last cut actually used.
        for (let i = 0; i < ids.length; i++) {
          await tx.query(`update learners set pace_denominator = $2 where id = $1`, [ids[i], cursors[i].pace]);
        }
      }
    });

    console.log("OK statistiques C1 créées.");
    console.log(JSON.stringify(counts));
    await report(db, estId);
    console.log(`Logins profs : prf1@demo.local (C1-Cercle, C1-Atfal) · ${PRF2_EMAIL} (C1-Murajaa)`);
  } finally {
    await db.close();
  }
}

async function report(db: PGlite, estId: string) {
  const rows = await db.query(
    `select g.name as cercle, u.email as prof,
            (select count(*)::int from group_members gm where gm.group_id = g.id and gm.left_on is null) as membres,
            (select count(*)::int from class_sessions s where s.group_id = g.id) as seances,
            (select count(*)::int from quran_evaluations e join class_sessions s on s.id = e.session_id where s.group_id = g.id) as recitations,
            (select count(*)::int from attendance_marks a join class_sessions s on s.id = a.session_id where s.group_id = g.id and a.status = 'absent') as absences
     from groups g left join auth.users u on u.id = g.teacher_id
     where g.establishment_id = $1 order by g.name`,
    [estId],
  );
  console.log(JSON.stringify(rows.rows, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.includes(DEMO_PASSWORD) ? "Échec du peuplement statistiques." : message);
  process.exit(1);
});

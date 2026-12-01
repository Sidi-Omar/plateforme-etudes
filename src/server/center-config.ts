import "server-only";

import { withUser, type Db } from "@/lib/db/client";
import { requireProfile } from "./queries";

export type FeeTier = { id: string; labelFr: string; labelAr: string | null; amountMad: number; learners: number };
export type CenterConfig = {
  restWeekdays: number[];
  revisionDelayDays: number;
  restDates: { id: string; onDate: string; label: string | null }[];
  groups: { id: string; name: string; nameAr: string | null; perWeek: number | null }[];
  teachers: { id: string; fullName: string; fullNameAr: string | null; perWeek: number | null }[];
  fees: FeeTier[];
};

async function read<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, fn);
}

const num = (value: unknown) => (value == null ? 0 : Number(value));
const txt = (value: unknown) => (value == null || value === "" ? null : String(value));
const iso = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "").slice(0, 10));
const perWeek = (value: unknown) => (value == null ? null : Number(value));

export async function listFeeTiers(establishmentId: string): Promise<FeeTier[]> {
  return read((db) => feeTiers(db, establishmentId));
}

async function feeTiers(db: Db, establishmentId: string): Promise<FeeTier[]> {
  const rows = await db.query(
    `select t.id, t.label_fr, t.label_ar, t.amount_mad,
            (select count(*) from learners l where l.fee_tier_id = t.id) as learners
     from fee_tiers t where t.establishment_id = $1
     order by t.sort_order, t.amount_mad desc, t.created_at`,
    [establishmentId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    labelFr: String(row.label_fr),
    labelAr: txt(row.label_ar),
    amountMad: num(row.amount_mad),
    learners: num(row.learners),
  }));
}

export async function centerConfig(establishmentId: string): Promise<CenterConfig> {
  return read(async (db) => {
    const config = await db.query(
      `select rest_weekdays, revision_delay_days from center_config where establishment_id = $1`,
      [establishmentId],
    );
    const raw = config[0]?.rest_weekdays;
    const restWeekdays = Array.isArray(raw) ? raw.map(Number) : [0];
    const delay = Number(config[0]?.revision_delay_days);
    const revisionDelayDays = Number.isInteger(delay) && delay >= 1 ? delay : 30;
    const dates = await db.query(
      `select id, on_date, label from center_rest_dates where establishment_id = $1 order by on_date`,
      [establishmentId],
    );
    const groups = await db.query(
      `select g.id, g.name, g.name_ar, f.per_week
       from groups g left join schedule_frequencies f on f.group_id = g.id
       where g.establishment_id = $1 and g.active
       order by g.name_ar nulls last, g.name`,
      [establishmentId],
    );
    const teachers = await db.query(
      `select d.id, d.full_name, d.full_name_ar, f.per_week
       from profiles_directory d
       left join schedule_frequencies f on f.teacher_id = d.id and f.establishment_id = $1
       where d.role = 'teacher' and d.establishment_id = $1 and d.active
       order by d.full_name_ar nulls last, d.full_name`,
      [establishmentId],
    );
    return {
      restWeekdays,
      revisionDelayDays,
      restDates: dates.map((row) => ({ id: String(row.id), onDate: iso(row.on_date), label: txt(row.label) })),
      groups: groups.map((row) => ({ id: String(row.id), name: String(row.name ?? ""), nameAr: txt(row.name_ar), perWeek: perWeek(row.per_week) })),
      teachers: teachers.map((row) => ({
        id: String(row.id),
        fullName: String(row.full_name ?? ""),
        fullNameAr: txt(row.full_name_ar),
        perWeek: perWeek(row.per_week),
      })),
      fees: await feeTiers(db, establishmentId),
    };
  });
}

export type TeacherPresence = {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  present: boolean | null;
  sessions: number;
};

/** EX-04: presence of the teachers of the centre on a day (mark + sessions held that day). */
export async function teacherPresence(establishmentId: string, date: string): Promise<TeacherPresence[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select d.id, d.full_name, d.full_name_ar,
              (select a.present from teacher_attendance a where a.teacher_id = d.id and a.on_date = $2::date) as present,
              (select count(*) from class_sessions s where s.teacher_id = d.id and s.session_date = $2::date) as sessions
       from profiles_directory d
       where d.role = 'teacher' and d.establishment_id = $1 and d.active
       order by d.full_name_ar nulls last, d.full_name`,
      [establishmentId, date],
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: txt(row.full_name_ar),
      present: row.present == null ? null : Boolean(row.present),
      sessions: num(row.sessions),
    }));
  });
}

/** Days after which a learned hizb is due for revision. 30 when the centre has no row yet. */
export async function revisionDelayDays(establishmentId: string): Promise<number> {
  return read(async (db) => {
    const rows = await db.query(`select revision_delay_days from center_config where establishment_id = $1`, [establishmentId]);
    const delay = Number(rows[0]?.revision_delay_days);
    return Number.isInteger(delay) && delay >= 1 ? delay : 30;
  });
}

/** Named fees visible to the user (RLS: his centre, or all for the super admin), for the learner form. */
export async function listFeeOptions() {
  return read(async (db) => {
    const rows = await db.query(
      `select id, establishment_id, label_fr, label_ar, amount_mad from fee_tiers order by sort_order, amount_mad desc, created_at`,
    );
    return rows.map((row) => ({
      id: String(row.id),
      establishmentId: String(row.establishment_id),
      labelFr: String(row.label_fr),
      labelAr: txt(row.label_ar),
      amountMad: num(row.amount_mad),
    }));
  });
}

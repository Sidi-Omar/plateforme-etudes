import { asDate, asText } from "@/lib/db/map";
import { read, requireProfile } from "./context";

export async function listAudit(filter: { actor?: string; day?: string } = {}) {
  const ctx = await requireProfile();
  const zone = ctx.establishment?.timezone || "Africa/Casablanca";
  const actor = filter.actor && /^[0-9a-f-]{36}$/i.test(filter.actor) ? filter.actor : null;
  const on = filter.day && /^\d{4}-\d{2}-\d{2}$/.test(filter.day) ? filter.day : null;
  return read(async (db) => {
    const rows = await db.query(
      `select a.id, a.action, a.entity, a.entity_id, a.created_at, a.summary, a.actor_id,
              p.full_name as actor_name, p.full_name_ar as actor_name_ar
       from audit_log a
       left join profiles p on p.id = a.actor_id
       where ($1::uuid is null or a.actor_id = $1::uuid)
         and ($2::date is null or (a.created_at at time zone $3)::date = $2::date)
       order by a.created_at desc
       limit 400`,
      [actor, on, zone],
    );
    return rows.map((row) => ({
      id: String(row.id),
      action: String(row.action),
      entity: String(row.entity),
      entityId: asText(row.entity_id),
      createdAt: String(row.created_at),
      actorId: asText(row.actor_id),
      actorName: asText(row.actor_name),
      actorNameAr: asText(row.actor_name_ar),
      summary: row.summary,
    }));
  });
}

/** 1.2.4a: names behind the identifiers kept in journal rows, and the people who can appear as authors. */
export async function auditLookups(refs: { learners: string[]; people: string[]; sessions: string[]; groups: string[]; grades: string[] }) {
  return read(async (db) => {
    const learners = refs.learners.length
      ? await db.query(`select id, full_name, full_name_ar from learners where id = any($1::uuid[])`, [refs.learners])
      : [];
    const people = refs.people.length
      ? await db.query(
          `select id, full_name, full_name_ar from profiles_directory where id = any($1::uuid[])
           union all select id, full_name, full_name_ar from guardians where id = any($1::uuid[])`,
          [refs.people],
        )
      : [];
    const sessions = refs.sessions.length
      ? await db.query(`select id, session_date, group_id from class_sessions where id = any($1::uuid[])`, [refs.sessions])
      : [];
    const groupIds = [...new Set([...refs.groups, ...sessions.map((row) => String(row.group_id))])];
    const groups = groupIds.length ? await db.query(`select id, name, name_ar from groups where id = any($1::uuid[])`, [groupIds]) : [];
    const grades = refs.grades.length
      ? await db.query(`select id, label_fr, label_ar from evaluation_grades where id = any($1::uuid[])`, [refs.grades])
      : [];
    const authors = await db.query(
      `select id, full_name, full_name_ar, role from profiles_directory
       where role in ('teacher', 'center_admin') order by role, full_name_ar nulls last, full_name`,
    );
    const person = (row: Record<string, unknown>) => ({ fullName: String(row.full_name ?? ""), fullNameAr: asText(row.full_name_ar) });
    return {
      learners: new Map(learners.map((row) => [String(row.id), person(row)])),
      people: new Map(people.map((row) => [String(row.id), person(row)])),
      sessions: new Map(sessions.map((row) => [String(row.id), { date: asDate(row.session_date) ?? "", groupId: String(row.group_id) }])),
      groups: new Map(groups.map((row) => [String(row.id), { name: String(row.name ?? ""), nameAr: asText(row.name_ar) }])),
      grades: new Map(grades.map((row) => [String(row.id), { labelFr: String(row.label_fr ?? ""), labelAr: String(row.label_ar ?? "") }])),
      authors: authors.map((row) => ({ id: String(row.id), role: String(row.role), ...person(row) })),
    };
  });
}

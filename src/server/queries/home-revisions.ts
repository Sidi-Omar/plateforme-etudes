import { asDate, asText } from "@/lib/db/map";
import { read } from "./context";
import { athmanHizbs } from "./portal";
import { portionOf } from "./sessions";

export type HomeLine = {
  hizb: number;
  on: string;
  known: boolean;
  status: string;
  note: string | null;
};

export function homeLines(rows: Record<string, unknown>[]): HomeLine[] {
  const lines: HomeLine[] = [];
  for (const row of rows) {
    if (row.declared_at_home !== true) continue;
    for (const hizb of athmanHizbs(row)) {
      lines.push({
        hizb,
        on: asDate(row.evaluated_on) ?? "",
        known: Boolean(row.validates),
        status: String(row.home_status ?? "pending"),
        note: asText(row.comment),
      });
    }
  }
  return lines.sort((a, b) => a.on.localeCompare(b.on) || a.hizb - b.hizb);
}

export async function listHomeRevisions(learnerId?: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.learner_id, e.evaluated_on, e.created_at, e.home_status, e.declared_at_home, e.comment,
              e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts, g.validates,
              l.full_name, l.full_name_ar
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       join learners l on l.id = e.learner_id
       where e.declared_at_home
         and e.cancelled_at is null
         and ($1::uuid is null or e.learner_id = $1)
       order by e.evaluated_on desc, e.created_at desc
       limit 40`,
      [learnerId ?? null],
    );
    return rows.flatMap((row) => {
      const line = homeLines([row])[0];
      if (!line) return [];
      return [
        {
          id: String(row.id),
          learnerId: String(row.learner_id),
          fullName: String(row.full_name ?? ""),
          fullNameAr: asText(row.full_name_ar),
          portion: portionOf(row),
          createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ""),
          ...line,
        },
      ];
    });
  });
}

export async function listCenterHomeRevisions(filter: { groupId?: string; q?: string } = {}) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.learner_id, e.evaluated_on, e.created_at, e.home_status, e.declared_at_home, e.comment,
              e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts, g.validates,
              l.full_name, l.full_name_ar,
              c.group_id, c.name as group_name, c.name_ar as group_name_ar
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       join learners l on l.id = e.learner_id
       left join lateral (
         select gm.group_id, gr.name, gr.name_ar
         from group_members gm
         join groups gr on gr.id = gm.group_id
         where gm.learner_id = l.id
           and gm.left_on is null
         order by gr.name
         limit 1
       ) c on true
       where e.declared_at_home
         and e.cancelled_at is null
         and ($1::uuid is null or c.group_id = $1)
         and (
           $2::text is null
           or l.full_name ilike '%' || $2 || '%'
           or coalesce(l.full_name_ar, '') ilike '%' || $2 || '%'
         )
       order by e.evaluated_on desc, e.created_at desc
       limit 80`,
      [filter.groupId || null, filter.q || null],
    );
    return rows.flatMap((row) => {
      const line = homeLines([row])[0];
      if (!line) return [];
      return [
        {
          id: String(row.id),
          learnerId: String(row.learner_id),
          fullName: String(row.full_name ?? ""),
          fullNameAr: asText(row.full_name_ar),
          portion: portionOf(row),
          groupId: asText(row.group_id),
          groupName: asText(row.group_name),
          groupNameAr: asText(row.group_name_ar),
          createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ""),
          ...line,
        },
      ];
    });
  });
}

export async function homeLinkMatches(learnerId: string, hash: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select 1 as ok from home_revision_links where learner_id = $1 and token_hash = $2 and active`,
      [learnerId, hash],
    );
    return rows.length > 0;
  });
}

export async function learnerHomeLink(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query<{ enabled: boolean; active: boolean | null }>(
      `select coalesce(s.home_revisions_enabled, true) as enabled, k.active
       from learners l
       left join level_settings s on s.establishment_id = l.establishment_id
       left join home_revision_links k on k.learner_id = l.id
       where l.id = $1`,
      [learnerId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      enabled: row.enabled !== false,
      active: row.active == null ? null : Boolean(row.active),
    };
  });
}

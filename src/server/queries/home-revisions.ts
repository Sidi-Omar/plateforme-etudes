import { withOwner } from "@/lib/db/client";
import { asDate, asText } from "@/lib/db/map";
import { unsealHomeToken } from "@/lib/home-link-seal";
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

/**
 * 1.5.2: home revisions over a period, as a plain information figure (no action asked from staff):
 * number of revision days (one learner, one day) and of distinct learners, read with the user's rights.
 */
export async function homeRevisionTotals(from: string, to: string) {
  return read(async (db) => {
    const rows = await db.query<{ days: number; learners: number }>(
      `select count(distinct (e.learner_id, e.evaluated_on))::int as days, count(distinct e.learner_id)::int as learners
       from quran_evaluations e
       where e.declared_at_home and e.cancelled_at is null
         and e.evaluated_on between $1::date and $2::date`,
      [from, to],
    );
    return { days: Number(rows[0]?.days ?? 0), learners: Number(rows[0]?.learners ?? 0) };
  });
}

/** Learners who declared a home revision in the period (for the learner filter). */
export async function homeRevisionLearners(from: string, to: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select distinct l.id, l.full_name, l.full_name_ar
       from quran_evaluations e join learners l on l.id = e.learner_id
       where e.declared_at_home and e.cancelled_at is null
         and e.evaluated_on between $1::date and $2::date
       order by l.full_name_ar, l.full_name`,
      [from, to],
    );
    return rows.map((row) => ({ id: String(row.id), fullName: String(row.full_name ?? ""), fullNameAr: asText(row.full_name_ar) }));
  });
}

export async function listCenterHomeRevisions(
  filter: { groupId?: string; q?: string; learnerId?: string; from?: string; to?: string } = {},
) {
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
         and ($3::uuid is null or e.learner_id = $3)
         and ($4::date is null or e.evaluated_on >= $4::date)
         and ($5::date is null or e.evaluated_on <= $5::date)
       order by e.evaluated_on desc, e.created_at desc
       limit 500`,
      [filter.groupId || null, filter.q || null, filter.learnerId || null, filter.from || null, filter.to || null],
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

/**
 * 1.5.0: for each hizb, the number of distinct days it was revised at home in the 30 days up to `today`
 * (same rule as the personal link). Read with the staff member's rights (RLS).
 */
export async function learnerHomeDays(learnerId: string, today: string): Promise<Record<number, number>> {
  return read(async (db) => {
    const rows = await db.query<{ hizb: number; days: number }>(
      `select h.hizb, count(distinct e.evaluated_on)::int as days
       from quran_evaluations e
       cross join lateral generate_series((e.unit_start - 1) / 8 + 1, (e.unit_end - 1) / 8 + 1) as h(hizb)
       where e.learner_id = $1
         and e.declared_at_home
         and e.cancelled_at is null
         and e.portion_mode = 'athman'
         and e.unit_denominator = 8
         and e.evaluated_on between $2::date - 29 and $2::date
       group by h.hizb`,
      [learnerId, today],
    );
    const days: Record<number, number> = {};
    for (const row of rows) days[Number(row.hizb)] = Number(row.days);
    return days;
  });
}

/**
 * 1.5.6: the active personal link token of a learner, from its sealed copy, so the file can show it again.
 * Access is checked first with the staff member's rights (RLS on learners); the sealed value is then read
 * with the owner role, as the link itself is written. Null for a revoked link or one created before 1.5.6.
 */
export async function learnerHomeToken(learnerId: string): Promise<string | null> {
  const visible = await read(async (db) => (await db.query(`select id from learners where id = $1`, [learnerId])).length > 0);
  if (!visible) return null;
  const rows = await withOwner((db) =>
    db.query<{ token_sealed: string | null }>(
      `select token_sealed from home_revision_links where learner_id = $1 and active`,
      [learnerId],
    ),
    { read: true },
  );
  return unsealHomeToken(rows[0]?.token_sealed);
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

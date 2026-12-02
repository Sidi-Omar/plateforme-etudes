import { asNumber } from "@/lib/db/map";
import { clampPage, learnerOrder, learnerWhere, type LearnerPageQuery } from "@/lib/learner-page";
import { parsePace } from "@/modules/quran/evaluation";
import type { Learner } from "@/lib/types";
import { read } from "./context";
import { LEARNER_SQL, attachGroups, attachLevels, learnerOf } from "./shared";

/**
 * 1.4.2: one page of /learners, filtered, sorted and paged in SQL (LIMIT / OFFSET + filtered COUNT(*)).
 * When the sort key is a computed column (level, progress, teacher, absences, last), every filtered row is
 * returned with `inMemory: true` so the page can sort it exactly like before and keep only one page.
 */
export async function listLearnersPage(
  query: LearnerPageQuery,
): Promise<{ rows: Learner[]; total: number; page: number; inMemory: boolean }> {
  return read(async (db) => {
    const { where, params } = learnerWhere(query);
    const counted = await db.query<{ n: number }>(`select count(*)::int as n from learners l ${where}`, params);
    const total = asNumber(counted[0]?.n);
    const order = learnerOrder(query);
    if (!order) {
      const rows = await db.query(`${LEARNER_SQL} ${where} order by l.full_name_ar, l.id`, params);
      const learners = await attachLevels(db, await attachGroups(db, rows.map(learnerOf)));
      return { rows: learners, total, page: clampPage(query.page, total, query.size), inMemory: true };
    }
    const page = clampPage(query.page, total, query.size);
    const rows = await db.query(
      `${LEARNER_SQL} ${where} ${order} limit $${params.length + 1} offset $${params.length + 2}`,
      [...params, query.size, page * query.size],
    );
    const learners = await attachLevels(db, await attachGroups(db, rows.map(learnerOf)));
    return { rows: learners, total, page, inMemory: false };
  });
}

/** 1.4.2: figures above the list, aggregated in SQL (GROUP BY) instead of loading every learner. */
export async function learnerOverview() {
  return read(async (db) => {
    const counts = await db.query<{ total: number; active: number }>(
      `select count(*)::int as total, (count(*) filter (where status = 'active'))::int as active from learners`,
    );
    const circles = await db.query<{ group_id: string; n: number }>(
      `select gm.group_id, count(distinct gm.learner_id)::int as n
       from group_members gm
       join groups gr on gr.id = gm.group_id
       join learners l on l.id = gm.learner_id
       where gm.left_on is null and l.status = 'active'
       group by gm.group_id`,
    );
    const none = await db.query<{ n: number }>(
      `select count(*)::int as n from learners l
       where l.status = 'active'
         and not exists (select 1 from group_members gm join groups gr on gr.id = gm.group_id
                         where gm.learner_id = l.id and gm.left_on is null)`,
    );
    const activeRows = await db.query(
      // Same order as the former full list, so equal-rank level buckets keep their order.
      `select l.id, l.establishment_id, l.pace_denominator from learners l where l.status = 'active' order by l.full_name_ar`,
    );
    const active = await attachLevels(
      db,
      activeRows.map((row) => ({
        id: String(row.id),
        establishmentId: String(row.establishment_id),
        paceDenominator: parsePace(row.pace_denominator),
      })),
    );
    return {
      total: asNumber(counts[0]?.total),
      activeCount: asNumber(counts[0]?.active),
      byCircle: new Map(circles.map((row) => [String(row.group_id), asNumber(row.n)])),
      noCircle: asNumber(none[0]?.n),
      active,
    };
  });
}

/**
 * 1.6.2: result of a session. For every member of the circle on that day, the answer is complete when the learner
 * is marked absent, or present with at least one recitation of the session (new or revision), or present and
 * marked « n'a pas récité ». The session is complete when every member's answer is.
 */
export type SessionResult = {
  members: number;
  present: number;
  absent: number;
  newLearners: number;
  revisionLearners: number;
  noRecitation: number;
  complete: number;
};

export type ResultTone = "complete" | "partial" | "none";

export function resultTone(result: SessionResult): ResultTone {
  if (result.members > 0 && result.complete >= result.members) return "complete";
  return result.complete > 0 ? "partial" : "none";
}

export function missingCount(result: SessionResult): number {
  return Math.max(0, result.members - result.complete);
}

/** Per learner, for the sheet: does the session already hold a complete answer for them? */
export function learnerAnswered(input: {
  attendance: string | null;
  recitations: number;
  noRecitation: boolean;
}): boolean {
  if (input.attendance === "absent" || input.attendance === "excused") return true;
  return input.recitations > 0 || input.noRecitation;
}

/**
 * 1.6.5: SQL (alias `s` = class_sessions): the session falls on a rest day of its centre, weekly rest or declared
 * rest date. Such a session is never « to complete ».
 */
export const SESSION_REST_DAY_SQL = `exists (
  select 1 from groups rg
  left join center_config rc on rc.establishment_id = rg.establishment_id
  where rg.id = s.group_id
    and (extract(dow from s.session_date)::int = any(coalesce(rc.rest_weekdays, '{0}'::smallint[]))
         or exists (select 1 from center_rest_dates rd where rd.establishment_id = rg.establishment_id and rd.on_date = s.session_date))
)`;

/** Tone shown for a session: a rest day wins over the completeness. */
export function sessionTone(input: { restDay?: boolean; cancelled?: boolean; result: SessionResult }): ResultTone | "rest" | "cancelled" {
  if (input.cancelled) return "cancelled";
  if (input.restDay) return "rest";
  return resultTone(input.result);
}

/**
 * SQL (alias `s` = class_sessions) giving one row of counts per session, as a lateral join. The members are those
 * of the circle on the session date.
 */
export const SESSION_RESULT_LATERAL = `left join lateral (
  select count(*)::int as members,
         count(*) filter (where x.absent)::int as absent,
         count(*) filter (where not x.absent and (x.marked or x.has_new or x.has_rev))::int as present,
         count(*) filter (where not x.absent and x.has_new)::int as new_learners,
         count(*) filter (where not x.absent and x.has_rev)::int as revision_learners,
         count(*) filter (where not x.absent and not (x.has_new or x.has_rev) and x.no_rec)::int as no_recitation,
         count(*) filter (where x.absent or x.has_new or x.has_rev or x.no_rec)::int as complete
  from (
    select coalesce(am.status in ('absent', 'excused'), false) as absent,
           coalesce(am.status in ('present', 'late'), false) as marked,
           coalesce(am.status in ('present', 'late') and am.no_recitation, false) as no_rec,
           exists (select 1 from quran_evaluations e
                   where e.session_id = s.id and e.learner_id = gm.learner_id and e.cancelled_at is null and e.kind = 'new') as has_new,
           exists (select 1 from quran_evaluations e
                   where e.session_id = s.id and e.learner_id = gm.learner_id and e.cancelled_at is null and e.kind = 'revision') as has_rev
    from group_members gm
    left join attendance_marks am on am.session_id = s.id and am.learner_id = gm.learner_id
    where gm.group_id = s.group_id
      and gm.joined_on <= s.session_date
      and (gm.left_on is null or gm.left_on > s.session_date)
  ) x
) r on true`;

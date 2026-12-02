import { SESSION_ABSENT_COUNT_SQL, SESSION_PRESENT_COUNT_SQL } from "./presence";

/**
 * 1.4.2 (audit, rapidité): month figures of every active circle in ONE grouped pass.
 * Before, each circle row ran four correlated sub-queries (sessions, presences, absences, recitations), and the
 * per-session presence count was evaluated twice. Now each held session is counted once in a CTE (same 1.3.1a
 * presence rule: SESSION_PRESENT_COUNT_SQL / SESSION_ABSENT_COUNT_SQL) and summed with GROUP BY.
 * $1 = first day, $2 = last day of the month.
 */
export const MONTH_CIRCLES_SQL = `
  with month_sessions as (
    select s.id, s.group_id,
           (${SESSION_PRESENT_COUNT_SQL})::int as present,
           (${SESSION_ABSENT_COUNT_SQL})::int as absent
    from class_sessions s
    join groups g on g.id = s.group_id and g.active
    where s.cancelled_at is null and s.session_date between $1::date and $2::date
  ),
  per_circle as (
    select group_id, count(*)::int as sessions, coalesce(sum(present), 0)::int as presences,
           coalesce(sum(absent), 0)::int as absences
    from month_sessions
    group by group_id
  ),
  per_circle_recitations as (
    select ms.group_id, count(*)::int as recitations
    from quran_evaluations e
    join month_sessions ms on ms.id = e.session_id
    where e.cancelled_at is null
    group by ms.group_id
  )
  select g.id, g.name, g.name_ar,
         coalesce(pc.sessions, 0)::int as sessions,
         coalesce(pc.presences, 0)::int as presences,
         coalesce(pc.absences, 0)::int as absences,
         coalesce(pr.recitations, 0)::int as recitations
  from groups g
  left join per_circle pc on pc.group_id = g.id
  left join per_circle_recitations pr on pr.group_id = g.id
  where g.active
  order by g.name`;

/** 1.4.2: centre list of the super-admin with its three counters from grouped CTEs (no sub-query per centre). */
export const CENTER_LIST_SQL = `
  with learner_counts as (
    select establishment_id, count(*)::int as n from learners where status = 'active' group by establishment_id
  ),
  staff_counts as (
    select establishment_id,
           (count(*) filter (where role = 'center_admin'))::int as directors,
           (count(*) filter (where role = 'teacher'))::int as teachers
    from profiles_directory
    where active
    group by establishment_id
  )
  select e.id, e.name, e.name_ar, e.city, e.phone, e.email, e.riwayah, e.active, e.logo_path, e.motto,
         coalesce(lc.n, 0) as learners,
         coalesce(sc.directors, 0) as directors,
         coalesce(sc.teachers, 0) as teachers
  from establishments e
  left join learner_counts lc on lc.establishment_id = e.id
  left join staff_counts sc on sc.establishment_id = e.id
  order by e.active desc, e.created_at desc`;

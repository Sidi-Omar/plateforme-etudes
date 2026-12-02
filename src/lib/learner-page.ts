/**
 * 1.4.2 (audit, rapidité): server-side pagination of /learners.
 * Pure helpers (no server import) so the SQL they build can be unit-tested on PGlite.
 */

export const LEARNER_PAGE_SIZES = [10, 25, 50] as const;
export const LEARNER_STATUSES = ["active", "paused", "withdrawn"] as const;
/** Sort keys done in SQL. The other columns (level, progress, teacher, absences, last) are computed values. */
export const SQL_SORT_KEYS = ["name", "group", "status", "kind", "phone", "enrollment", "fee"] as const;

export type LearnerPageQuery = {
  q: string;
  status: string | null;
  group: string | null;
  sortKey: string | null;
  sortDir: "asc" | "desc";
  /** 0-based. */
  page: number;
  size: number;
  locale: "ar" | "fr";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * URL first, saved view preference second (so a shared link opens the same page, and a plain visit keeps
 * the user's stored filters, sort and page size).
 */
export function parseLearnerPageParams(
  params: Params,
  defaults: { filters: Record<string, string>; sortKey: string | null; sortDir: "asc" | "desc" | null; pageSize: number },
  locale: "ar" | "fr",
  sortable: string[],
): LearnerPageQuery {
  const rawStatus = one(params, "status") ?? defaults.filters.status ?? "all";
  const rawGroup = one(params, "group") ?? defaults.filters.group ?? "all";
  const rawSize = Number(one(params, "size") ?? defaults.pageSize);
  const rawSort = one(params, "sort");
  const sortKey = rawSort === undefined ? defaults.sortKey : rawSort && sortable.includes(rawSort) ? rawSort : null;
  const rawDir = one(params, "dir") ?? defaults.sortDir ?? "asc";
  const rawPage = Math.floor(Number(one(params, "page") ?? 1));
  return {
    q: (one(params, "q") ?? "").trim().slice(0, 100),
    status: (LEARNER_STATUSES as readonly string[]).includes(rawStatus) ? rawStatus : null,
    group: UUID.test(rawGroup) ? rawGroup : null,
    sortKey,
    sortDir: rawDir === "desc" ? "desc" : "asc",
    page: Number.isFinite(rawPage) && rawPage > 1 ? rawPage - 1 : 0,
    size: (LEARNER_PAGE_SIZES as readonly number[]).includes(rawSize) ? rawSize : 25,
    locale,
  };
}

function nameExpr(locale: "ar" | "fr", latin: string, arabic: string) {
  return locale === "ar"
    ? `coalesce(nullif(btrim(${arabic}), ''), btrim(coalesce(${latin}, '')))`
    : `coalesce(nullif(btrim(coalesce(${latin}, '')), ''), btrim(coalesce(${arabic}, '')))`;
}

/** WHERE clause on `learners l` (same matching rules as the former client-side filter). */
export function learnerWhere(query: Pick<LearnerPageQuery, "q" | "status" | "group">) {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (query.status) {
    params.push(query.status);
    clauses.push(`l.status = $${params.length}`);
  }
  if (query.group) {
    params.push(query.group);
    clauses.push(
      `exists (select 1 from group_members gm join groups gr on gr.id = gm.group_id
               where gm.learner_id = l.id and gm.left_on is null and gm.group_id = $${params.length}::uuid)`,
    );
  }
  if (query.q) {
    params.push(`%${query.q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`);
    const p = `$${params.length}`;
    clauses.push(
      `(coalesce(l.full_name, '') ilike ${p} or coalesce(l.full_name_ar, '') ilike ${p} or coalesce(l.phone, '') ilike ${p}
        or exists (select 1 from group_members gm join groups gr on gr.id = gm.group_id
                   where gm.learner_id = l.id and gm.left_on is null
                     and (coalesce(gr.name, '') ilike ${p} or coalesce(gr.name_ar, '') ilike ${p})))`,
    );
  }
  return { where: clauses.length ? `where ${clauses.join(" and ")}` : "", params };
}

/** ORDER BY for the SQL sort keys; null when the key is a computed column (sorted in memory). */
export function learnerOrder(query: Pick<LearnerPageQuery, "sortKey" | "sortDir" | "locale">): string | null {
  const dir = query.sortDir === "desc" ? "desc" : "asc";
  const name = nameExpr(query.locale, "l.full_name", "l.full_name_ar");
  if (!query.sortKey) return `order by l.full_name_ar, l.id`;
  if (!(SQL_SORT_KEYS as readonly string[]).includes(query.sortKey)) return null;
  const expr: Record<string, string> = {
    name,
    group: `coalesce((select string_agg(${nameExpr(query.locale, "gr.name", "gr.name_ar")}, ' · ' order by gm.joined_on)
                      from group_members gm join groups gr on gr.id = gm.group_id
                      where gm.learner_id = l.id and gm.left_on is null), '')`,
    status: `l.status::text`,
    kind: `l.kind::text`,
    phone: `coalesce(l.phone, '')`,
    enrollment: `l.enrollment_date`,
    fee: `l.monthly_fee_mad`,
  };
  return `order by ${expr[query.sortKey]} ${dir}, ${name} asc, l.id`;
}

/** Same comparator as the DataTable (numbers numerically, text with numeric collation). */
export function compareCells(left: string, right: string, dir: "asc" | "desc") {
  const sign = dir === "desc" ? -1 : 1;
  const numbers = left !== "" && right !== "" && !Number.isNaN(Number(left)) && !Number.isNaN(Number(right));
  if (numbers) return (Number(left) - Number(right)) * sign;
  return left.localeCompare(right, undefined, { numeric: true }) * sign;
}

export function clampPage(page: number, total: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  return Math.min(Math.max(0, page), pages - 1);
}

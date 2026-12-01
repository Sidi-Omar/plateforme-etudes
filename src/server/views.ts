import "server-only";

import { withUser } from "@/lib/db/client";
import type { Profile } from "@/lib/types";
import {
  defaultColumnIds,
  defaultFilters,
  isScreen,
  sanitizeBlocks,
  sanitizeColumns,
  sanitizeDisplay,
  sanitizeFilters,
  sanitizePageSize,
  sanitizeSort,
  type DashboardBlock,
  type Density,
  type SavedView,
  type ScreenId,
  type TextSize,
} from "@/lib/views";

export type DisplayPrefs = { textSize: TextSize; density: Density; circle: 8 | 16 };

export type ViewState = {
  columns: string[];
  sortKey: string | null;
  sortDir: "asc" | "desc" | null;
  filters: Record<string, string>;
  pageSize: number;
  views: SavedView[];
  canShare: boolean;
};

function textArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.startsWith("{")) {
    return value
      .slice(1, -1)
      .split(",")
      .map((part) => part.replace(/^"|"$/g, ""))
      .filter(Boolean);
  }
  return [];
}

function filtersOf(value: unknown): Record<string, string> {
  return sanitizeFilters(value);
}

export async function loadView(profile: Profile, screen: ScreenId): Promise<ViewState> {
  const canShare = profile.role === "center_admin" || profile.role === "super_admin";
  return withUser(profile.id, async (db) => {
    const rows = await db.query(
      `select columns, sort_key, sort_dir, filters, page_size
       from view_preferences where screen = $1`,
      [screen],
    );
    const saved = await db.query(
      `select id, user_id, name, shared, columns, sort_key, sort_dir, filters
       from saved_views where screen = $1
       order by shared desc, name`,
      [screen],
    );
    const stored = rows[0];
    const columns = sanitizeColumns(screen, profile.role, stored ? textArray(stored.columns) : null);
    const sort = sanitizeSort(stored?.sort_key, stored?.sort_dir, columns);
    return {
      columns,
      sortKey: sort.sortKey,
      sortDir: sort.sortDir,
      filters: stored ? filtersOf(stored.filters) : defaultFilters(screen),
      pageSize: stored ? sanitizePageSize(stored.page_size) : 25,
      canShare,
      views: saved.map((row) => {
        const viewColumns = sanitizeColumns(screen, profile.role, textArray(row.columns));
        const viewSort = sanitizeSort(row.sort_key, row.sort_dir, viewColumns);
        return {
          id: String(row.id),
          name: String(row.name ?? ""),
          shared: row.shared === true,
          own: String(row.user_id) === profile.id,
          columns: viewColumns,
          sortKey: viewSort.sortKey,
          sortDir: viewSort.sortDir,
          filters: filtersOf(row.filters),
        };
      }),
    };
  });
}

export async function writeView(
  profile: Profile,
  screen: ScreenId,
  input: {
    columns: string[];
    sortKey: string | null;
    sortDir: "asc" | "desc" | null;
    filters: Record<string, string>;
    pageSize: number;
  },
) {
  const columns = sanitizeColumns(screen, profile.role, input.columns);
  const sort = sanitizeSort(input.sortKey, input.sortDir, columns);
  const filters = sanitizeFilters(input.filters);
  const pageSize = sanitizePageSize(input.pageSize);
  await withUser(profile.id, (db) =>
    db.query(
      `insert into view_preferences (user_id, establishment_id, screen, columns, sort_key, sort_dir, filters, page_size)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
       on conflict (user_id, screen) do update
       set columns = excluded.columns,
           sort_key = excluded.sort_key,
           sort_dir = excluded.sort_dir,
           filters = excluded.filters,
           page_size = excluded.page_size,
           updated_at = now()`,
      [profile.id, profile.establishmentId, screen, columns, sort.sortKey, sort.sortDir, JSON.stringify(filters), pageSize],
    ),
  );
}

export async function clearView(profile: Profile, screen: ScreenId) {
  await withUser(profile.id, (db) => db.query(`delete from view_preferences where screen = $1`, [screen]));
  return {
    columns: defaultColumnIds(screen, profile.role),
    sortKey: null as string | null,
    sortDir: null as "asc" | "desc" | null,
    filters: defaultFilters(screen),
    pageSize: 25,
  };
}

export async function writeNamedView(
  profile: Profile,
  screen: ScreenId,
  input: {
    name: string;
    shared: boolean;
    columns: string[];
    sortKey: string | null;
    sortDir: "asc" | "desc" | null;
    filters: Record<string, string>;
  },
) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("invalid");
  const columns = sanitizeColumns(screen, profile.role, input.columns);
  const sort = sanitizeSort(input.sortKey, input.sortDir, columns);
  const filters = sanitizeFilters(input.filters);
  const shared = input.shared && (profile.role === "center_admin" || profile.role === "super_admin");
  await withUser(profile.id, (db) =>
    db.query(
      `insert into saved_views (user_id, establishment_id, screen, name, columns, sort_key, sort_dir, filters, shared)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [profile.id, profile.establishmentId, screen, name, columns, sort.sortKey, sort.sortDir, JSON.stringify(filters), shared],
    ),
  );
}

export async function loadDashboard(profile: Profile): Promise<DashboardBlock[]> {
  if (profile.role !== "center_admin" && profile.role !== "teacher") return sanitizeBlocks(profile.role, null);
  return withUser(profile.id, async (db) => {
    const rows = await db.query(`select blocks from dashboard_layouts`);
    return sanitizeBlocks(profile.role, rows[0]?.blocks ?? null);
  });
}

export async function writeDashboard(profile: Profile, blocks: unknown) {
  const clean = sanitizeBlocks(profile.role, blocks);
  if (profile.role !== "center_admin" && profile.role !== "teacher") return clean;
  await withUser(profile.id, (db) =>
    db.query(
      `insert into dashboard_layouts (user_id, establishment_id, blocks)
       values ($1, $2, $3::jsonb)
       on conflict (user_id) do update set blocks = excluded.blocks, updated_at = now()`,
      [profile.id, profile.establishmentId, JSON.stringify(clean)],
    ),
  );
  return clean;
}

async function circleColumnReady(db: { query: (sql: string, params?: unknown[]) => Promise<unknown[]> }) {
  const rows = await db.query(
    `select 1 as ok
     from information_schema.columns
     where table_schema = 'public'
       and table_name = 'display_preferences'
       and column_name = 'circle_parts'`,
  );
  return rows.length > 0;
}

export async function loadDisplay(profile: Profile): Promise<DisplayPrefs> {
  return withUser(profile.id, async (db) => {
    const ready = await circleColumnReady(db);
    const rows = ready
      ? await db.query(`select text_size, density, circle_parts from display_preferences`)
      : await db.query(`select text_size, density from display_preferences`);
    return sanitizeDisplay(rows[0]?.text_size, rows[0]?.density, ready ? rows[0]?.circle_parts : 8);
  });
}

export async function writeDisplay(profile: Profile, textSize: unknown, density: unknown, circle: unknown): Promise<DisplayPrefs> {
  const clean = sanitizeDisplay(textSize, density, circle);
  await withUser(profile.id, async (db) => {
    const ready = await circleColumnReady(db);
    if (!ready) {
      await db.query(
        `insert into display_preferences (user_id, establishment_id, text_size, density)
         values ($1, $2, $3, $4)
         on conflict (user_id) do update
         set text_size = excluded.text_size, density = excluded.density, updated_at = now()`,
        [profile.id, profile.establishmentId, clean.textSize, clean.density],
      );
      return;
    }
    await db.query(
      `insert into display_preferences (user_id, establishment_id, text_size, density, circle_parts)
       values ($1, $2, $3, $4, $5)
       on conflict (user_id) do update
       set text_size = excluded.text_size,
           density = excluded.density,
           circle_parts = excluded.circle_parts,
           updated_at = now()`,
      [profile.id, profile.establishmentId, clean.textSize, clean.density, clean.circle],
    );
  });
  return clean;
}

export async function renameSavedView(profile: Profile, id: string, name: string) {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new Error("invalid");
  await withUser(profile.id, async (db) => {
    const rows = await db.query(`update saved_views set name = $2 where id = $1 returning id`, [id, clean]);
    if (!rows.length) throw new Error("forbidden");
  });
}

export async function deleteSavedView(profile: Profile, id: string) {
  await withUser(profile.id, async (db) => {
    const rows = await db.query(`delete from saved_views where id = $1 returning id`, [id]);
    if (!rows.length) throw new Error("forbidden");
  });
}

export async function shareSavedView(profile: Profile, id: string, shared: boolean) {
  const allowed = shared && (profile.role === "center_admin" || profile.role === "super_admin");
  if (shared && !allowed) throw new Error("forbidden");
  await withUser(profile.id, async (db) => {
    const rows = await db.query(`update saved_views set shared = $2 where id = $1 returning id`, [id, allowed]);
    if (!rows.length) throw new Error("forbidden");
  });
}

export function assertScreen(value: string, role: Profile["role"]): ScreenId {
  if (!isScreen(value) || defaultColumnIds(value, role).length === 0) throw new Error("forbidden");
  return value;
}

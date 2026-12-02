import { FEATURES } from "./features";
import type { Role } from "@/lib/types";

const STAFF: Role[] = ["super_admin", "center_admin", "teacher"];
const MANAGERS: Role[] = ["super_admin", "center_admin"];

export type ColumnSpec = {
  id: string;
  essential?: boolean;
  roles: readonly Role[];
};

export type TabSpec = {
  id: string;
  roles: readonly Role[];
};

export type BlockSpec = {
  id: string;
  roles: readonly Role[];
};

export const SCREENS = [
  "learners",
  "teachers",
  "groups",
  "sessions",
  "guardians",
  "payments",
  "unpaid",
  "exams",
  "centers",
] as const;

export type ScreenId = (typeof SCREENS)[number];

export const COLUMNS: Record<ScreenId, ColumnSpec[]> = {
  learners: [
    { id: "name", essential: true, roles: STAFF },
    { id: "group", essential: true, roles: STAFF },
    { id: "level", essential: true, roles: STAFF },
    { id: "progress", roles: STAFF },
    { id: "status", roles: STAFF },
    { id: "kind", roles: STAFF },
    { id: "teacher", roles: MANAGERS },
    { id: "phone", roles: STAFF },
    { id: "absences", roles: STAFF },
    { id: "last", roles: STAFF },
    { id: "enrollment", roles: STAFF },
    { id: "fee", roles: MANAGERS },
  ],
  teachers: [
    { id: "name", essential: true, roles: MANAGERS },
    { id: "phone", roles: MANAGERS },
    { id: "email", roles: MANAGERS },
    { id: "status", roles: MANAGERS },
  ],
  groups: [
    { id: "name", essential: true, roles: STAFF },
    { id: "teacher", essential: true, roles: MANAGERS },
    { id: "members", roles: STAFF },
    { id: "level", roles: STAFF },
    { id: "schedule", roles: STAFF },
    { id: "status", roles: STAFF },
  ],
  sessions: [
    { id: "date", essential: true, roles: STAFF },
    { id: "group", essential: true, roles: STAFF },
    { id: "status", essential: true, roles: STAFF },
    { id: "teacher", essential: true, roles: MANAGERS },
    { id: "marks", roles: STAFF },
  ],
  guardians: [
    { id: "name", essential: true, roles: MANAGERS },
    { id: "phone", roles: MANAGERS },
    { id: "children", roles: MANAGERS },
    { id: "email", roles: MANAGERS },
    { id: "status", roles: MANAGERS },
    { id: "payments", roles: MANAGERS },
  ],
  payments: [
    { id: "receipt", essential: true, roles: MANAGERS },
    { id: "payer", essential: true, roles: MANAGERS },
    { id: "amount", essential: true, roles: MANAGERS },
    { id: "date", roles: MANAGERS },
    { id: "method", roles: MANAGERS },
    { id: "status", roles: MANAGERS },
  ],
  unpaid: [
    { id: "name", essential: true, roles: MANAGERS },
    { id: "months", roles: MANAGERS },
    { id: "remainder", essential: true, roles: MANAGERS },
    { id: "scope", roles: MANAGERS },
  ],
  exams: [
    { id: "name", essential: true, roles: STAFF },
    { id: "group", essential: true, roles: STAFF },
    { id: "level", essential: true, roles: STAFF },
    { id: "hizbs", roles: STAFF },
  ],
  centers: [
    { id: "name", essential: true, roles: ["super_admin"] },
    { id: "city", essential: true, roles: ["super_admin"] },
    { id: "learners", roles: ["super_admin"] },
    { id: "phone", roles: ["super_admin"] },
    { id: "status", roles: ["super_admin"] },
  ],
};

export const TABS: Record<string, TabSpec[]> = {
  learner: [
    { id: "progress", roles: STAFF },
    { id: "profil", roles: STAFF },
    { id: "stats", roles: STAFF },
    { id: "exams", roles: STAFF },
    { id: "payments", roles: MANAGERS },
  ],
  teacher: [
    { id: "profil", roles: MANAGERS },
    { id: "groups", roles: MANAGERS },
  ],
  group: [
    { id: "members", roles: STAFF },
    { id: "sessions", roles: STAFF },
    { id: "settings", roles: STAFF },
  ],
  center: [
    { id: "fiche", roles: ["super_admin"] },
    { id: "directors", roles: ["super_admin"] },
    { id: "settings", roles: ["super_admin"] },
  ],
  guardian: [
    { id: "profil", roles: MANAGERS },
    { id: "children", roles: MANAGERS },
    { id: "payments", roles: MANAGERS },
    { id: "access", roles: MANAGERS },
  ],
};

export const BLOCKS: BlockSpec[] = [
  { id: "stats", roles: ["center_admin", "teacher"] },
  { id: "unpaid", roles: ["center_admin"] },
  { id: "alerts", roles: ["center_admin", "teacher"] },
  { id: "levels", roles: ["center_admin", "teacher"] },
  { id: "struggling", roles: ["center_admin", "teacher"] },
  { id: "progress", roles: ["center_admin", "teacher"] },
  { id: "today", roles: ["center_admin", "teacher"] },
  { id: "memos", roles: ["center_admin", "teacher"] },
];

export function isScreen(value: string): value is ScreenId {
  return (SCREENS as readonly string[]).includes(value);
}

export function allowedColumns(screen: string, role: Role): ColumnSpec[] {
  if (!isScreen(screen)) return [];
  return COLUMNS[screen].filter((column) => column.roles.includes(role));
}

export function defaultColumnIds(screen: string, role: Role): string[] {
  const columns = allowedColumns(screen, role);
  const essential = columns.filter((column) => column.essential).map((column) => column.id);
  return essential.length > 0 ? essential : columns.slice(0, 1).map((column) => column.id);
}

export function sanitizeColumns(screen: string, role: Role, requested: string[] | null | undefined): string[] {
  const allowed = new Set(allowedColumns(screen, role).map((column) => column.id));
  const picked: string[] = [];
  for (const id of requested ?? []) {
    if (allowed.has(id) && !picked.includes(id)) picked.push(id);
  }
  return picked.length > 0 ? picked : defaultColumnIds(screen, role);
}

export function defaultFilters(screen: string): Record<string, string> {
  if (screen === "learners" || screen === "teachers" || screen === "groups") return { status: "active" };
  if (screen === "exams") return { eligible: "yes" };
  return {};
}

export function sanitizeFilters(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!/^[a-z0-9_]{1,32}$/.test(key) || typeof value !== "string") continue;
    const trimmed = value.trim().slice(0, 80);
    if (trimmed) filters[key] = trimmed;
  }
  return filters;
}

export function sanitizePageSize(value: unknown): number {
  const size = Number(value);
  return size === 10 || size === 50 ? size : 25;
}

export function sanitizeSort(key: unknown, dir: unknown, columns: string[]): { sortKey: string | null; sortDir: "asc" | "desc" | null } {
  const sortKey = typeof key === "string" && columns.includes(key) ? key : null;
  const sortDir = dir === "desc" ? "desc" : sortKey ? "asc" : null;
  return { sortKey, sortDir: sortKey ? sortDir : null };
}

export function allowedTabs(record: string, role: Role): TabSpec[] {
  return (TABS[record] ?? []).filter(
    (tab) => tab.roles.includes(role) && (FEATURES.exams || !(record === "learner" && tab.id === "exams")),
  );
}

export function resolveTab(record: string, role: Role, requested: string | undefined): string {
  const tabs = allowedTabs(record, role);
  if (requested && tabs.some((tab) => tab.id === requested)) return requested;
  // 1.4.0: the learner file opens on Avancement, not on Profil or Statistiques.
  if (record === "learner") {
    const progress = tabs.find((tab) => tab.id === "progress");
    if (progress) return progress.id;
  }
  return tabs[0]?.id ?? "profil";
}

export type DashboardBlock = { id: string; visible: boolean };

export function screensForRole(role: Role): ScreenId[] {
  return SCREENS.filter((screen) => COLUMNS[screen].some((column) => column.roles.includes(role)));
}

const QUIET_BLOCKS = new Set(["levels", "struggling", "progress"]);

export function defaultBlocks(role: Role): DashboardBlock[] {
  const quiet = role === "teacher" ? QUIET_BLOCKS : new Set([...QUIET_BLOCKS, "memos"]);
  return BLOCKS.filter((block) => block.roles.includes(role)).map((block) => ({
    id: block.id,
    visible: !quiet.has(block.id),
  }));
}

export type SavedView = {
  id: string;
  name: string;
  shared: boolean;
  own: boolean;
  columns: string[];
  sortKey: string | null;
  sortDir: "asc" | "desc" | null;
  filters: Record<string, string>;
};

export type TextSize = "normal" | "large" | "xlarge";
export type Density = "comfortable" | "compact";

export type CircleParts = 8 | 16;

export function sanitizeCircle(value: unknown): CircleParts {
  return value === 16 || value === "16" ? 16 : 8;
}

export function sanitizeDisplay(
  text: unknown,
  density: unknown,
  circle?: unknown,
): { textSize: TextSize; density: Density; circle: CircleParts } {
  const textSize: TextSize = text === "large" || text === "xlarge" ? text : "normal";
  return { textSize, density: density === "compact" ? "compact" : "comfortable", circle: sanitizeCircle(circle) };
}

export function sanitizeBlocks(role: Role, stored: unknown): DashboardBlock[] {
  const defaults = defaultBlocks(role);
  if (!Array.isArray(stored)) return defaults;
  const allowed = new Set(defaults.map((block) => block.id));
  const fallback = new Map(defaults.map((block) => [block.id, block.visible]));
  const seen: string[] = [];
  const visibility = new Map<string, boolean>();
  for (const item of stored) {
    if (!item || typeof item !== "object") continue;
    const id = "id" in item && typeof item.id === "string" ? item.id : "";
    if (!allowed.has(id) || seen.includes(id)) continue;
    seen.push(id);
    visibility.set(id, !("visible" in item) || item.visible !== false);
  }
  return [...seen, ...defaults.map((block) => block.id).filter((id) => !seen.includes(id))].map((id) => ({
    id,
    visible: visibility.has(id) ? visibility.get(id) === true : fallback.get(id) === true,
  }));
}

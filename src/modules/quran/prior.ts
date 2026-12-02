import type { Covering, HizbCell } from "./board";
import { portionHizbs, type Portion } from "./evaluation";
import { daysBefore } from "./follow";

export type AcquiredDirection = "asc" | "desc";

export function parseAcquiredDirection(value: unknown): AcquiredDirection {
  return value === "asc" ? "asc" : "desc";
}

export function parseAcquiredHizbs(value: unknown): number | null {
  if (value == null || value === "") return null;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 0 || count > 60) return null;
  return count;
}

/** Hizbs declared as already acquired: from 60 down, or from 1 up. */
export function priorHizbs(count: number | null, direction: AcquiredDirection = "desc"): number[] {
  const n = count == null ? 0 : Math.min(60, Math.max(0, Math.floor(count)));
  if (n === 0) return [];
  return direction === "asc"
    ? Array.from({ length: n }, (_, index) => index + 1)
    : Array.from({ length: n }, (_, index) => 60 - index);
}

/** Covering rows for declared prior hizbs. Whole hizbs, so they merge without double-counting. */
export function priorCovering(count: number | null, direction: AcquiredDirection = "desc"): Covering[] {
  return priorHizbs(count, direction).map((hizb) => ({
    kind: "new",
    validates: true,
    portion: { mode: "athman" as const, denominator: 8 as const, start: (hizb - 1) * 8 + 1, end: hizb * 8 },
  }));
}

/** Nouveau while some of the 60 are still uncovered; only revisions once all 60 are covered. */
export function suggestedKind(acquiredCount: number): "new" | "revision" {
  return acquiredCount >= 60 ? "revision" : "new";
}

export type ProgressTone = HizbCell["tone"] | "due";

/** An acquired hizb whose last revision (or recitation) is older than the delay becomes due. */
export function applyRevisionAlert(
  cells: HizbCell[],
  lastActivity: Map<number, string>,
  today: string,
  staleDays: number,
): (Omit<HizbCell, "tone"> & { tone: ProgressTone })[] {
  const days = Number.isInteger(staleDays) && staleDays >= 1 ? staleDays : 30;
  const cutoff = daysBefore(today, days);
  return cells.map((cell) => {
    if (cell.tone !== "acquired") return cell;
    const last = lastActivity.get(cell.number);
    if (!last || last < cutoff) return { ...cell, tone: "due" as const };
    return cell;
  });
}


/** Latest recitation or revision date per hizb. */
export function lastActivityByHizb(
  history: { on: string; kind?: string; cancelled?: boolean; portion: Portion }[],
): Map<number, string> {
  const last = new Map<number, string>();
  for (const row of history) {
    if (row.cancelled || row.kind === "exam") continue;
    const hizbs =
      row.portion.mode === "athman"
        ? portionHizbs(row.portion)
        : row.portion.mode === "verse"
          ? [row.portion.hizb]
          : [];
    for (const hizb of hizbs) {
      const prev = last.get(hizb);
      if (!prev || row.on > prev) last.set(hizb, row.on);
    }
  }
  return last;
}

import type { Covering, HizbCell } from "./board";
import { portionHizbs, sixteenthSet, type Portion } from "./evaluation";
import type { Mushaf } from "./progress";
import { sixteenthsFromVerses } from "./verse-cover";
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

type ActivityRow = { on: string; kind?: string; cancelled?: boolean; portion: Portion };

/**
 * 1.6.4: sixteenths of each hizb recited or revised within the window [from, to] (cancelled rows and exams left out).
 * Verse portions count through the mushaf when it is given.
 */
export function revisedSixteenthsByHizb(rows: ActivityRow[], from: string, to: string, mushaf?: Mushaf): Map<number, number> {
  const units = new Set<number>();
  const verses: Covering[] = [];
  for (const row of rows) {
    if (row.cancelled || row.kind === "exam" || row.on < from || row.on > to) continue;
    if (row.portion.mode === "athman") for (const unit of sixteenthSet(row.portion)) units.add(unit);
    else if (row.portion.mode === "verse") verses.push({ kind: "new", validates: true, portion: row.portion });
  }
  for (const unit of sixteenthsFromVerses(verses, mushaf)) units.add(unit);
  const byHizb = new Map<number, number>();
  for (const unit of units) {
    const hizb = Math.floor((unit - 1) / 16) + 1;
    byHizb.set(hizb, (byHizb.get(hizb) ?? 0) + 1);
  }
  return byHizb;
}

/**
 * An acquired hizb whose last revision (or recitation) is older than the delay becomes due.
 * 1.6.4: with the history, an acquired hizb stays acquired only when all of it (16/16) was recited or revised within
 * the delay. Partly revised, it stays due and carries `revised` (sixteenths done, 1–15): the map fills that part of
 * the cell, « révision en cours ». The lists keep counting it as to revise.
 */
export function applyRevisionAlert(
  cells: HizbCell[],
  lastActivity: Map<number, string>,
  today: string,
  staleDays: number,
  history?: ActivityRow[],
  mushaf?: Mushaf,
): (Omit<HizbCell, "tone"> & { tone: ProgressTone; revised?: number })[] {
  const days = Number.isInteger(staleDays) && staleDays >= 1 ? staleDays : 30;
  const cutoff = daysBefore(today, days);
  const revised = history ? revisedSixteenthsByHizb(history, cutoff, today, mushaf) : null;
  return cells.map((cell) => {
    if (cell.tone !== "acquired") return cell;
    if (revised) {
      const done = Math.min(16, revised.get(cell.number) ?? 0);
      if (done >= 16) return cell;
      return done > 0 ? { ...cell, tone: "due" as const, revised: done } : { ...cell, tone: "due" as const };
    }
    const last = lastActivity.get(cell.number);
    if (!last || last < cutoff) return { ...cell, tone: "due" as const };
    return cell;
  });
}

/** 1.6.4: colour of a map cell; a due hizb partly revised is filled from the bottom with the acquired colour. */
export function hizbCellBackground(cell: { tone: string; revised?: number }): string {
  if (cell.tone === "due" && cell.revised) {
    const part = Math.round((cell.revised / 16) * 100);
    return `linear-gradient(to top, var(--success) ${part}%, var(--due) ${part}%)`;
  }
  if (cell.tone === "due") return "var(--due)";
  if (cell.tone === "acquired" || cell.tone === "fresh") return "var(--success)";
  if (cell.tone === "started") return "var(--started)";
  return "var(--border)";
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

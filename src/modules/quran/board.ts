import { sixteenthSet, type Pace, type Portion } from "./evaluation";
import type { Mushaf } from "./progress";
import { sixteenthsFromVerses } from "./verse-cover";

export type HizbTone = "acquired" | "started" | "empty";

export type HizbCell = {
  number: number;
  tone: HizbTone;
  covered: number;
  shownDone: number;
  shownParts: number;
};

const HIZBS = 60;
const SIXTEENTHS = 16;

export type Covering = {
  kind: string;
  validates: boolean;
  portion: Portion;
};

/** Sixteenths covered by a validating new memorization. Revisions do not color the map. */
export function coveredSixteenths(history: Covering[], mushaf?: Mushaf): Set<number> {
  const covered = new Set<number>();
  for (const item of history) {
    if (item.kind !== "new" || !item.validates || item.portion.mode !== "athman") continue;
    for (const unit of sixteenthSet(item.portion)) covered.add(unit);
  }
  for (const unit of sixteenthsFromVerses(history, mushaf)) covered.add(unit);
  return covered;
}

/**
 * 1.5.4: the one count of memorized hizbs, used everywhere (learners list « Avancement », level, learner file,
 * session sheet, level exams): hizbs entirely covered (16/16) by the covering given — the caller passes the
 * hizbs declared at enrolment (priorCovering) and the validated new recitations, in eighths or verses.
 */
export function acquiredHizbCount(history: Covering[], mushaf?: Mushaf): number {
  const covered = coveredSixteenths(history, mushaf);
  let count = 0;
  for (let hizb = 0; hizb < HIZBS; hizb += 1) {
    let full = true;
    for (let unit = hizb * SIXTEENTHS + 1; unit <= (hizb + 1) * SIXTEENTHS; unit += 1) {
      if (!covered.has(unit)) {
        full = false;
        break;
      }
    }
    if (full) count += 1;
  }
  return count;
}

/**
 * Sixty hizbs, each acquired (16/16), in progress, or not started.
 * The fraction uses the learner's current cut when it divides the covered sixteenths.
 * A remainder thinner than that cut stays visible as sixteenths (for example 1/16).
 */
export function hizbBoard(history: Covering[], pace: Pace, mushaf?: Mushaf): HizbCell[] {
  const covered = coveredSixteenths(history, mushaf);
  const width = SIXTEENTHS / pace;
  return Array.from({ length: HIZBS }, (_, index) => {
    const number = index + 1;
    const origin = index * SIXTEENTHS;
    let count = 0;
    for (let unit = 1; unit <= SIXTEENTHS; unit += 1) {
      if (covered.has(origin + unit)) count += 1;
    }
    const aligned = Math.floor(count / width);
    const tone: HizbTone = count === SIXTEENTHS ? "acquired" : count > 0 ? "started" : "empty";
    if (tone === "acquired") {
      return { number, tone, covered: count, shownDone: pace, shownParts: pace };
    }
    if (aligned === 0) {
      return { number, tone, covered: count, shownDone: count, shownParts: count === 0 ? pace : SIXTEENTHS };
    }
    return { number, tone, covered: count, shownDone: aligned, shownParts: pace };
  });
}

/** Locals of one hizb whose sixteenths are fully covered at the chosen cut. */
export function localsFromSixteenths(covered: Set<number>, hizb: number, pace: Pace): number[] {
  const width = SIXTEENTHS / pace;
  const locals: number[] = [];
  for (let local = 1; local <= pace; local += 1) {
    const start = (hizb - 1) * SIXTEENTHS + (local - 1) * width + 1;
    let full = true;
    for (let unit = start; unit < start + width; unit += 1) {
      if (!covered.has(unit)) full = false;
    }
    if (full) locals.push(local);
  }
  return locals;
}

/** Locals of one hizb whose sixteenths are fully covered at the learner's cut. */
export function coveredLocals(history: Covering[], hizb: number, pace: Pace, mushaf?: Mushaf): number[] {
  return localsFromSixteenths(coveredSixteenths(history, mushaf), hizb, pace);
}

/** Hizb in progress, or the next one not started, in the learner's direction (1→60 or 60→1). */
export function currentHizb(cells: { number: number; tone: string }[], direction: "asc" | "desc" = "asc"): number {
  const ordered = direction === "desc" ? [...cells].reverse() : cells;
  const started = ordered.find((cell) => cell.tone === "started");
  if (started) return started.number;
  const empty = ordered.find((cell) => cell.tone === "empty");
  if (empty) return empty.number;
  return direction === "desc" ? (cells[0]?.number ?? 1) : (cells[cells.length - 1]?.number ?? 1);
}

export function fractionLabel(cell: HizbCell): string | null {
  if (cell.tone !== "started") return null;
  return `${cell.shownDone}/${cell.shownParts}`;
}

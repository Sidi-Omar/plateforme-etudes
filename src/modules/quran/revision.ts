import { absoluteUnits, portionHizbs, type Portion } from "./evaluation";
import { daysBefore } from "./follow";

/** New memorization keeps the cuts it already had. */
export const NEW_PORTIONS = [16, 8, 4, "verse"] as const;

/** Revision is only a quarter, a half, or one hizb. */
export const REVISION_PORTIONS = [4, 2, 1] as const;

export type NewPortion = (typeof NEW_PORTIONS)[number];
export type RevisionPortion = (typeof REVISION_PORTIONS)[number];

export function portionsFor(kind: "new"): readonly NewPortion[];
export function portionsFor(kind: "revision"): readonly RevisionPortion[];
export function portionsFor(kind: "new" | "revision"): readonly NewPortion[] | readonly RevisionPortion[] {
  return kind === "revision" ? REVISION_PORTIONS : NEW_PORTIONS;
}

export function isRevisionPortion(value: number): value is RevisionPortion {
  return value === 4 || value === 2 || value === 1;
}

/** Gray, dark orange, or green on the revision map. */
export type RevisionTone = "unlearned" | "due" | "fresh";

/**
 * Gray: the hizb is not learned.
 * Dark orange: learned, and never revised, or the last revision is older than the delay.
 * Green: learned, and the last revision is within the delay (the delay day itself still counts).
 */
export function revisionTone(learned: boolean, lastOn: string | null, on: string, delayDays: number): RevisionTone {
  if (!learned) return "unlearned";
  const days = Number.isInteger(delayDays) && delayDays >= 1 ? delayDays : 30;
  if (!lastOn || lastOn > on) return "due";
  const limit = daysBefore(on, days);
  return lastOn < limit ? "due" : "fresh";
}

/** Latest revision of this hizb on or before the session day. A portion counts when it overlaps the hizb. */
export function lastRevisedOn(hizb: number, revisions: { on: string; portion: Portion }[], on: string): string | null {
  let last: string | null = null;
  for (const row of revisions) {
    if (row.on > on || row.portion.mode !== "athman") continue;
    if (!portionHizbs(row.portion).includes(hizb)) continue;
    if (last == null || row.on > last) last = row.on;
  }
  return last;
}

/** One tone per hizb, 1 to 60. `learned[0]` is hizb 1. */
export function revisionMap(
  learned: readonly boolean[],
  revisions: { on: string; portion: Portion }[],
  on: string,
  delayDays: number,
): RevisionTone[] {
  return Array.from({ length: 60 }, (_, index) =>
    revisionTone(Boolean(learned[index]), lastRevisedOn(index + 1, revisions, on), on, delayDays),
  );
}

export type RevisionDraft = {
  hizb: number;
  part: number;
  denominator: RevisionPortion;
  gradeId: string;
  comment: string;
  /** Saved row to drop if the teacher unselects it: "denom:start:end". */
  loaded: string;
};

/** A revision row that is exactly one quarter, one half, or one hizb. */
export function revisionDraft(portion: Portion, gradeId: string, comment: string | null): RevisionDraft | null {
  if (portion.mode !== "athman" || !isRevisionPortion(portion.denominator)) return null;
  const units = absoluteUnits(portion);
  if (units.length !== 1) return null;
  const unit = units[0];
  if (unit == null) return null;
  const hizb = Math.floor((unit - 1) / portion.denominator) + 1;
  const part = ((unit - 1) % portion.denominator) + 1;
  if (hizb < 1 || hizb > 60 || part < 1 || part > portion.denominator) return null;
  return {
    hizb,
    part,
    denominator: portion.denominator,
    gradeId,
    comment: comment ?? "",
    loaded: `${portion.denominator}:${portion.start}:${portion.end}`,
  };
}

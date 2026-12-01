import { unitsFromLocal, type AthmanPortion, type Pace, type UnitDenom } from "./evaluation";

export type CircleDenom = UnitDenom;

/** Today's recitation, in absolute parts of one hizb circle (4, 8 or 16). */
export type CircleSpot = {
  denominator: CircleDenom;
  hizb: number;
  localStart: number;
  localEnd: number;
  endHizb: number;
};

export type SliceTone = "done" | "today" | "open";

const HIZBS = 60;

export function absoluteUnit(denominator: CircleDenom, hizb: number, local: number): number {
  return (hizb - 1) * denominator + local;
}

export function splitUnit(denominator: CircleDenom, abs: number): { hizb: number; local: number } {
  const max = HIZBS * denominator;
  const clamped = Math.min(Math.max(abs, 1), max);
  return {
    hizb: Math.floor((clamped - 1) / denominator) + 1,
    local: ((clamped - 1) % denominator) + 1,
  };
}

export function spotStart(spot: CircleSpot): number {
  return absoluteUnit(spot.denominator, spot.hizb, spot.localStart);
}

export function spotEnd(spot: CircleSpot): number {
  return absoluteUnit(spot.denominator, spot.endHizb, spot.localEnd);
}

export function spotFromPortion(portion: AthmanPortion): CircleSpot {
  const hizb = Math.floor((portion.start - 1) / portion.denominator) + 1;
  const endHizb = Math.floor((portion.end - 1) / portion.denominator) + 1;
  return {
    denominator: portion.denominator,
    hizb,
    endHizb,
    localStart: ((portion.start - 1) % portion.denominator) + 1,
    localEnd: ((portion.end - 1) % portion.denominator) + 1,
  };
}

export function portionFromSpot(spot: CircleSpot): AthmanPortion {
  return unitsFromLocal(spot.denominator, spot.hizb, spot.localStart, spot.localEnd, spot.endHizb);
}

function unitSixteenths(denominator: CircleDenom, abs: number): { start: number; end: number } {
  const width = 16 / denominator;
  return { start: (abs - 1) * width + 1, end: abs * width };
}

/** Map a range onto another circle. Aligned ranges stay exact; a partial eighth widens to the eighth that contains it. */
export function convertSpot(spot: CircleSpot, denominator: CircleDenom): CircleSpot {
  if (spot.denominator === denominator) return spot;
  const start16 = unitSixteenths(spot.denominator, spotStart(spot)).start;
  const end16 = unitSixteenths(spot.denominator, spotEnd(spot)).end;
  const width = 16 / denominator;
  const start = splitUnit(denominator, Math.floor((start16 - 1) / width) + 1);
  const end = splitUnit(denominator, Math.ceil(end16 / width));
  return {
    denominator,
    hizb: start.hizb,
    localStart: start.local,
    endHizb: end.hizb,
    localEnd: end.local,
  };
}

/**
 * Parts before today's start are already recited. The range itself is today.
 * A tap at or after the start moves the end there. Tapping the current end again shortens it by one part, never before the start.
 */
export function sliceTone(spot: CircleSpot, hizb: number, local: number): SliceTone {
  const abs = absoluteUnit(spot.denominator, hizb, local);
  if (abs < spotStart(spot)) return "done";
  if (abs <= spotEnd(spot)) return "today";
  return "open";
}

/** Toggle one part. Other parts stay as they are, including holes before the clicked part. */
export function togglePart(selected: number[], local: number, total: number): number[] {
  if (!Number.isInteger(local) || local < 1 || local > total) return selected;
  if (selected.includes(local)) return selected.filter((part) => part !== local);
  return [...selected, local].sort((a, b) => a - b);
}

export function tapSlice(spot: CircleSpot, hizb: number, local: number): CircleSpot {
  const tapped = absoluteUnit(spot.denominator, hizb, local);
  const start = spotStart(spot);
  const end = spotEnd(spot);
  if (tapped < start || (tapped === end && end === start)) return spot;
  const nextEnd = tapped === end && end > start ? end - 1 : tapped;
  const split = splitUnit(spot.denominator, nextEnd);
  return { ...spot, endHizb: split.hizb, localEnd: split.local };
}

export function shiftHizb(hizb: number, delta: number): number {
  return Math.min(HIZBS, Math.max(1, hizb + delta));
}

/** A passage already saved keeps its own cut. A new passage opens on the learner's current cut (1/4, 1/8 or 1/16). */
export function circleForLearner(pace: Pace, today: CircleDenom | null): CircleDenom {
  if (today) return today;
  return pace;
}

/** Circle opened from one hizb. The suggested stop is kept when it falls in that hizb. */
export function spotForHizb(hizb: number, pace: Pace, suggestion: AthmanPortion): CircleSpot {
  const suggested = convertSpot(spotFromPortion(suggestion), pace);
  if (suggested.hizb === hizb) return { ...suggested, denominator: pace };
  return { denominator: pace, hizb, localStart: 1, localEnd: 1, endHizb: hizb };
}

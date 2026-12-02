import { eighthSpan, type Eighth } from "./progress";
import type { Surah } from "./reference";

export type Pace = 4 | 8 | 16;

/** A learner's cut, or a revision portion (1 = one hizb, 2 = one half). */
export type UnitDenom = 1 | 2 | Pace;

export function parsePace(value: unknown): Pace {
  const number = Number(value);
  if (number === 4 || number === 16) return number;
  return 8;
}

export function parseUnitDenom(value: unknown): UnitDenom {
  const number = Number(value);
  if (number === 1 || number === 2 || number === 4 || number === 8 || number === 16) return number;
  return 8;
}

export type AthmanPortion = {
  mode: "athman";
  denominator: UnitDenom;
  start: number;
  end: number;
  /** Absolute units actually recited. Absent means the inclusive range start..end. */
  parts?: number[];
};

export type AyahPortion = {
  mode: "ayah";
  surahStart: number;
  ayahStart: number;
  surahEnd: number;
  ayahEnd: number;
};

/** Verses inside one hizb, without a surah span. */
export type VersePortion = {
  mode: "verse";
  hizb: number;
  verseFrom: number;
  verseTo: number;
  /** Surahs chosen in the verse picker (1.2.2a). Absent on 1.2.2 rows. */
  surahFrom?: number;
  surahTo?: number;
};

export type Portion = AthmanPortion | AyahPortion | VersePortion;

/** Cut remembered for the next recitation: a fraction, or verses. */
export type RecitationCut = Pace | "verse";

/**
 * Last recitation wins. A learner who never recited keeps the initial cut.
 * A revision of a half or a whole hizb is not a memorization cut, so it is skipped.
 */
export function rememberedCut(history: { portion: Portion }[], initial: Pace): RecitationCut {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const portion = history[index]?.portion;
    if (!portion) continue;
    if (portion.mode === "verse" || portion.mode === "ayah") return "verse";
    if (portion.denominator === 4 || portion.denominator === 8 || portion.denominator === 16) return portion.denominator;
  }
  return initial;
}

export type EvalFact = {
  id: string;
  on: string;
  kind: string;
  validates: boolean;
  portion: Portion;
  gradeValue: number;
  gradeId: string;
};

export type Quantity = {
  hizbs: number;
  eighths: number;
  sixteenths: number;
  totalSixteenths: number;
};

const HIZBS = 60;
const SIXTEENTHS = HIZBS * 16;

export function toSixteenths(portion: AthmanPortion): { start: number; end: number } {
  const factor = 16 / portion.denominator;
  return {
    start: (portion.start - 1) * factor + 1,
    end: portion.end * factor,
  };
}

/** Absolute units of a portion. A part list is exact; otherwise the range is filled. */
export function absoluteUnits(portion: AthmanPortion): number[] {
  if (portion.parts && portion.parts.length > 0) {
    return [...portion.parts].filter((unit) => Number.isInteger(unit)).sort((a, b) => a - b);
  }
  const units: number[] = [];
  for (let unit = portion.start; unit <= portion.end; unit += 1) units.push(unit);
  return units;
}

/** Sixteenths covered by the recited parts only. Holes in a part list are not filled. */
export function sixteenthSet(portion: AthmanPortion): number[] {
  const factor = 16 / portion.denominator;
  const covered: number[] = [];
  for (const unit of absoluteUnits(portion)) {
    const start = (unit - 1) * factor + 1;
    for (let sixteenth = start; sixteenth < start + factor; sixteenth += 1) covered.push(sixteenth);
  }
  return covered;
}

export function portionFromParts(denominator: UnitDenom, hizb: number, locals: number[]): AthmanPortion | null {
  const parts = [...new Set(locals)]
    .filter((local) => Number.isInteger(local) && local >= 1 && local <= denominator)
    .sort((a, b) => a - b);
  if (parts.length === 0 || hizb < 1 || hizb > HIZBS) return null;
  const absolute = parts.map((local) => (hizb - 1) * denominator + local);
  return {
    mode: "athman",
    denominator,
    start: absolute[0],
    end: absolute[absolute.length - 1],
    parts: absolute,
  };
}

export function fromSixteenths(start: number, end: number, pace: Pace): AthmanPortion {
  const width = 16 / pace;
  const aligned = (start - 1) % width === 0 && end % width === 0 && end - start + 1 === width;
  if (!aligned) {
    return { mode: "athman", denominator: 16, start, end };
  }
  return {
    mode: "athman",
    denominator: pace,
    start: (start - 1) / width + 1,
    end: end / width,
  };
}

export type HizbDirection = "asc" | "desc";

function hizbOfPortion(portion: Portion): number[] {
  if (portion.mode === "athman") return portionHizbs(portion);
  if (portion.mode === "verse") return [portion.hizb];
  return [];
}

/**
 * Direction of new memorization: usual 60→1, some learners 1→60.
 * Taken from the chronological sequence of new portions.
 */
export function memorizationDirection(
  history: { on: string; kind: string; portion: Portion }[],
  before?: string,
): HizbDirection {
  const hizbs = history
    .filter((item) => item.kind === "new" && (!before || item.on < before))
    .sort((a, b) => a.on.localeCompare(b.on))
    .flatMap((item) => hizbOfPortion(item.portion));
  if (hizbs.length === 0) return "asc";
  if (hizbs.length === 1) return hizbs[0] === 60 ? "desc" : "asc";
  const first = hizbs[0];
  const last = hizbs[hizbs.length - 1];
  if (last < first) return "desc";
  if (last > first) return "asc";
  return first === 60 ? "desc" : "asc";
}

/** Next new-memorization unit from the whole history. Revisions do not move the stop. */
export function nextNewPortion(
  history: { on: string; kind: string; validates: boolean; portion: Portion }[],
  pace: Pace,
  before: string,
): { last: { portion: AthmanPortion; validates: boolean } | null; next: AthmanPortion } {
  const last = history
    .filter((item): item is typeof item & { portion: AthmanPortion } => item.on < before && item.kind === "new" && item.portion.mode === "athman")
    .sort((a, b) => a.on.localeCompare(b.on))
    .at(-1);
  const picked = last ? { portion: last.portion, validates: last.validates } : null;
  return { last: picked, next: suggestNext(picked, pace, memorizationDirection(history, before)) };
}

function firstUnitOfHizb(hizb: number, pace: Pace): AthmanPortion {
  const width = 16 / pace;
  const start = (hizb - 1) * 16 + 1;
  return fromSixteenths(start, start + width - 1, pace);
}

function lastUnitOfHizb(hizb: number, pace: Pace): AthmanPortion {
  const width = 16 / pace;
  const end = hizb * 16;
  return fromSixteenths(end - width + 1, end, pace);
}

export function suggestNext(
  last: { portion: Portion; validates: boolean } | null,
  pace: Pace,
  direction: HizbDirection = "asc",
): AthmanPortion {
  if (!last || last.portion.mode !== "athman") {
    return { mode: "athman", denominator: pace, start: 1, end: 1 };
  }
  if (!last.validates) return { ...last.portion };
  const span = toSixteenths(last.portion);
  const hizb = Math.floor((span.end - 1) / 16) + 1;
  const atHizbEnd = span.end % 16 === 0;
  if (atHizbEnd && direction === "desc") {
    if (hizb <= 1) return lastUnitOfHizb(1, pace);
    return firstUnitOfHizb(hizb - 1, pace);
  }
  if (span.end >= SIXTEENTHS) {
    return { mode: "athman", denominator: 16, start: SIXTEENTHS, end: SIXTEENTHS };
  }
  const next = span.end + 1;
  const width = 16 / pace;
  if ((next - 1) % width !== 0) {
    return { mode: "athman", denominator: 16, start: next, end: next };
  }
  const unit = (next - 1) / width + 1;
  return { mode: "athman", denominator: pace, start: unit, end: unit };
}

export function portionHizbs(portion: AthmanPortion): number[] {
  const hizbs = new Set<number>();
  for (const sixteenth of sixteenthSet(portion)) hizbs.add(Math.floor((sixteenth - 1) / 16) + 1);
  return [...hizbs].sort((a, b) => a - b);
}

export function covers(outer: Portion, inner: Portion): boolean {
  if (outer.mode !== inner.mode) return false;
  if (outer.mode === "athman" && inner.mode === "athman") {
    const outerUnits = new Set(sixteenthSet(outer));
    return sixteenthSet(inner).every((unit) => outerUnits.has(unit));
  }
  if (outer.mode === "ayah" && inner.mode === "ayah") {
    const outerStart = outer.surahStart * 1000 + outer.ayahStart;
    const outerEnd = outer.surahEnd * 1000 + outer.ayahEnd;
    const innerStart = inner.surahStart * 1000 + inner.ayahStart;
    const innerEnd = inner.surahEnd * 1000 + inner.ayahEnd;
    return outerStart <= innerStart && outerEnd >= innerEnd;
  }
  if (outer.mode === "verse" && inner.mode === "verse") {
    if (outer.surahFrom && outer.surahTo && inner.surahFrom && inner.surahTo) {
      return (
        outer.hizb === inner.hizb &&
        outer.surahFrom * 1000 + outer.verseFrom <= inner.surahFrom * 1000 + inner.verseFrom &&
        outer.surahTo * 1000 + outer.verseTo >= inner.surahTo * 1000 + inner.verseTo
      );
    }
    return outer.hizb === inner.hizb && outer.verseFrom <= inner.verseFrom && outer.verseTo >= inner.verseTo;
  }
  return false;
}

function inPeriod(on: string, from: string, to: string) {
  return on >= from && on <= to;
}

export function newlyMemorized(facts: EvalFact[], from: string, to: string): Quantity {
  const sixteenths = facts
    .filter((fact) => fact.kind === "new" && fact.validates && fact.portion.mode === "athman" && inPeriod(fact.on, from, to))
    .reduce((sum, fact) => sum + sixteenthSet(fact.portion as AthmanPortion).length, 0);
  return quantityFromSixteenths(sixteenths);
}

export function ayahsNewlyMemorized(facts: EvalFact[], from: string, to: string): number {
  return facts.filter(
    (fact) => fact.kind === "new" && fact.validates && fact.portion.mode === "ayah" && inPeriod(fact.on, from, to),
  ).length;
}

export function memorizedHizbs(
  history: { on: string; kind: string; validates: boolean; portion: Portion }[],
  before: string,
): number[] {
  const hizbs = new Set<number>();
  for (const item of history) {
    if (item.on >= before || item.kind !== "new" || !item.validates) continue;
    if (item.portion.mode !== "athman") continue;
    for (const hizb of portionHizbs(item.portion)) hizbs.add(hizb);
  }
  return [...hizbs].sort((a, b) => a - b);
}

export function hizbPortion(hizb: number): AthmanPortion {
  return { mode: "athman", denominator: 8, start: (hizb - 1) * 8 + 1, end: hizb * 8 };
}

export function revisionLines(facts: EvalFact[], from: string, to: string): { hizb: number; gradeId: string; on: string }[] {
  const lines: { hizb: number; gradeId: string; on: string }[] = [];
  for (const fact of facts) {
    if (fact.kind !== "revision" || !inPeriod(fact.on, from, to)) continue;
    if (fact.portion.mode !== "athman") continue;
    for (const hizb of portionHizbs(fact.portion)) lines.push({ hizb, gradeId: fact.gradeId, on: fact.on });
  }
  return lines.sort((a, b) => a.hizb - b.hizb || a.on.localeCompare(b.on) || a.gradeId.localeCompare(b.gradeId));
}

export function revisionHizbs(facts: EvalFact[], from: string, to: string): number[] {
  const hizbs = new Set<number>();
  for (const fact of facts) {
    if (fact.kind !== "revision" || fact.portion.mode !== "athman" || !inPeriod(fact.on, from, to)) continue;
    for (const hizb of portionHizbs(fact.portion)) hizbs.add(hizb);
  }
  return [...hizbs].sort((a, b) => a - b);
}

export function portionsToRedo(facts: EvalFact[], to: string): Portion[] {
  const ordered = facts.filter((fact) => fact.on <= to).slice().sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  const open: EvalFact[] = [];
  for (const fact of ordered) {
    if (fact.validates) {
      for (let index = open.length - 1; index >= 0; index -= 1) {
        if (covers(fact.portion, open[index].portion)) open.splice(index, 1);
      }
      continue;
    }
    open.push(fact);
  }
  return open.map((fact) => fact.portion);
}

export function gradeStats(facts: EvalFact[], from: string, to: string) {
  const inWindow = facts.filter((fact) => inPeriod(fact.on, from, to));
  const byGrade = new Map<string, { gradeId: string; value: number; count: number }>();
  let sum = 0;
  for (const fact of inWindow) {
    sum += fact.gradeValue;
    const current = byGrade.get(fact.gradeId) ?? { gradeId: fact.gradeId, value: fact.gradeValue, count: 0 };
    current.count += 1;
    byGrade.set(fact.gradeId, current);
  }
  return {
    count: inWindow.length,
    average: inWindow.length ? sum / inWindow.length : null,
    distribution: [...byGrade.values()].sort((a, b) => b.value - a.value),
  };
}

export function quantityFromSixteenths(total: number): Quantity {
  const hizbs = Math.floor(total / 16);
  const rest = total % 16;
  return {
    hizbs,
    eighths: Math.floor(rest / 2),
    sixteenths: rest % 2,
    totalSixteenths: total,
  };
}

export type CitedUnit = {
  hizb: number;
  unit: number;
  denominator: UnitDenom;
  nameAr: string;
  surah: number;
  ayah: number;
};

/** Hizb, traditional thumn name, and the surah:ayah a teacher opens the mushaf at. */
export function describeUnit(
  portion: AthmanPortion,
  eighths: Eighth[],
  surahs: Surah[],
  edge: "start" | "end" = "end",
): CitedUnit | null {
  if (eighths.length === 0 || surahs.length === 0) return null;
  const hizb =
    edge === "start"
      ? Math.floor((portion.start - 1) / portion.denominator) + 1
      : Math.floor((portion.end - 1) / portion.denominator) + 1;
  const local =
    edge === "start"
      ? ((portion.start - 1) % portion.denominator) + 1
      : ((portion.end - 1) % portion.denominator) + 1;
  const cited = citedThumn(portion.denominator, local, edge);
  const index = eighths.findIndex((item) => item.hizb === hizb && item.thumn === cited.thumn);
  if (index < 0) return null;
  const eighth = eighths[index];
  const opening = cited.opening;
  const point = opening ? { surah: eighth.surah, ayah: eighth.ayah } : eighthSpan(eighths, index, surahs).end;
  return {
    hizb,
    unit: local,
    denominator: portion.denominator,
    nameAr: eighth.nameAr,
    surah: point.surah,
    ayah: point.ayah,
  };
}

export function locate(portion: AthmanPortion): { hizb: number; localStart: number; localEnd: number } {
  const hizb = Math.floor((portion.start - 1) / portion.denominator) + 1;
  const endHizb = Math.floor((portion.end - 1) / portion.denominator) + 1;
  return {
    hizb,
    localStart: ((portion.start - 1) % portion.denominator) + 1,
    localEnd: endHizb === hizb ? ((portion.end - 1) % portion.denominator) + 1 : portion.denominator,
  };
}

/** Quarter 1 is eighths 1–2, a half is four eighths, an eighth is itself, a sixteenth is the half of an eighth. */
export function citedThumn(denominator: UnitDenom, local: number, edge: "start" | "end"): { thumn: number; opening: boolean } {
  if (denominator === 1) {
    return edge === "start" ? { thumn: 1, opening: true } : { thumn: 8, opening: false };
  }
  if (denominator === 2) {
    return edge === "start"
      ? { thumn: (local - 1) * 4 + 1, opening: true }
      : { thumn: local * 4, opening: false };
  }
  if (denominator === 16) {
    return { thumn: Math.ceil(local / 2), opening: edge === "start" || local % 2 === 1 };
  }
  if (denominator === 4) {
    return edge === "start"
      ? { thumn: (local - 1) * 2 + 1, opening: true }
      : { thumn: local * 2, opening: false };
  }
  return { thumn: local, opening: edge === "start" };
}

export function unitsFromLocal(denominator: UnitDenom, hizb: number, localStart: number, localEnd: number, endHizb = hizb): AthmanPortion {
  const start = (hizb - 1) * denominator + localStart;
  const end = (endHizb - 1) * denominator + localEnd;
  return { mode: "athman", denominator, start, end };
}

export function defaultPeriod(today: string): { from: string; to: string } {
  const [year, month, day] = today.split("-").map(Number);
  const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const length = new Date(Date.UTC(previous.year, previous.month, 0)).getUTCDate();
  const clamped = Math.min(day, length);
  const from = `${previous.year}-${String(previous.month).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
  return { from, to: today };
}

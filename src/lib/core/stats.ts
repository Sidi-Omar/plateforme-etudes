import { daysBefore } from "@/modules/quran/follow";
import type { Portion } from "@/modules/quran/evaluation";
import { coveredSixteenths } from "@/modules/quran/board";
import { presenceLines, type PresenceFact } from "./presence";

export type StatsPeriod = "month" | "week7";

export type GradeStep = {
  value: number;
  labelFr: string;
  labelAr: string;
};

export type DayPresenceBar = {
  date: string;
  state: "present" | "absent" | "rest";
  present: number;
  expected: number;
};

/** Inclusive range: current calendar month up to today, or the last 7 days. */
export function periodRange(today: string, period: StatsPeriod): { from: string; to: string } {
  if (period === "week7") return { from: daysBefore(today, 6), to: today };
  const [year, month] = today.split("-").map(Number);
  return { from: `${year}-${String(month).padStart(2, "0")}-01`, to: today };
}

export function lastSevenDates(today: string): string[] {
  return Array.from({ length: 7 }, (_, index) => daysBefore(today, 6 - index));
}

export function daysAfter(iso: string, days: number): string {
  return daysBefore(iso, -days);
}

export function coveredHizbCount(board: { tone: string }[]): number {
  return board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").length;
}

export function coveragePercent(covered: number, total = 60): number {
  if (total <= 0) return 0;
  return Math.round((covered / total) * 100);
}

/** Newly covered sixteenths on each day (validating new memorization only). */
export function newSixteenthsByDay(
  history: { on: string; kind: string; validates: boolean; cancelled?: boolean; portion: Portion }[],
): { on: string; sixteenths: number }[] {
  const covering: { kind: string; validates: boolean; portion: Portion }[] = [];
  const byDay = new Map<string, number>();
  const ordered = [...history]
    .filter((item) => !item.cancelled)
    .sort((a, b) => a.on.localeCompare(b.on));
  let seen = 0;
  let index = 0;
  while (index < ordered.length) {
    const day = ordered[index].on;
    while (index < ordered.length && ordered[index].on === day) {
      const item = ordered[index];
      covering.push({ kind: item.kind, validates: item.validates, portion: item.portion });
      index += 1;
    }
    const total = coveredSixteenths(covering).size;
    const added = total - seen;
    seen = total;
    if (added) byDay.set(day, added);
  }
  return [...byDay.entries()].map(([on, sixteenths]) => ({ on, sixteenths }));
}

/** Average weekly pace over the last `weeks` weeks, in hizbs and eighths. */
export function weeklyPace(
  points: { on: string; sixteenths: number }[],
  today: string,
  weeks = 4,
): { eighthsPerWeek: number; hizbsPerWeek: number } {
  const from = daysBefore(today, weeks * 7 - 1);
  const total = points.filter((point) => point.on >= from && point.on <= today).reduce((sum, point) => sum + point.sixteenths, 0);
  const eighthsPerWeek = total / 2 / weeks;
  return { eighthsPerWeek, hizbsPerWeek: eighthsPerWeek / 8 };
}

export type EndEstimate = { kind: "done" } | { kind: "unknown" } | { kind: "date"; date: string };

export function estimateEndDate(covered: number, hizbsPerWeek: number, today: string, total = 60): EndEstimate {
  if (covered >= total) return { kind: "done" };
  if (!(hizbsPerWeek > 0)) return { kind: "unknown" };
  const days = Math.ceil(((total - covered) / hizbsPerWeek) * 7);
  return { kind: "date", date: daysAfter(today, days) };
}

export type AppreciationSummary = {
  average: number | null;
  lower: GradeStep | null;
  upper: GradeStep | null;
};

/** Mean of recorded grade values, placed between the two neighbouring steps of the centre scale. */
export function averageAppreciation(values: number[], scale: GradeStep[]): AppreciationSummary {
  const usable = values.filter((value) => Number.isFinite(value));
  if (!usable.length) return { average: null, lower: null, upper: null };
  const average = usable.reduce((sum, value) => sum + value, 0) / usable.length;
  const steps = [...scale].sort((a, b) => a.value - b.value);
  if (!steps.length) return { average, lower: null, upper: null };
  if (average <= steps[0].value) return { average, lower: steps[0], upper: steps[0] };
  const last = steps[steps.length - 1];
  if (average >= last.value) return { average, lower: last, upper: last };
  for (let index = 0; index < steps.length - 1; index += 1) {
    const left = steps[index];
    const right = steps[index + 1];
    if (average >= left.value && average <= right.value) {
      if (average === left.value) return { average, lower: left, upper: left };
      if (average === right.value) return { average, lower: right, upper: right };
      return { average, lower: left, upper: right };
    }
  }
  return { average, lower: last, upper: last };
}

export function nearestGrade(average: number, scale: GradeStep[]): GradeStep | null {
  if (!scale.length) return null;
  return [...scale].sort((a, b) => Math.abs(a.value - average) - Math.abs(b.value - average) || a.value - b.value)[0] ?? null;
}

export function formatAverageNumber(value: number, locale: "ar" | "fr"): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-MA" : "fr-MA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * One bar per calendar day in `dates`.
 * A day without a held session is rest. Otherwise the official 1.3.1a rule applies.
 */
export function dayPresenceBars(
  dates: string[],
  facts: PresenceFact[],
): DayPresenceBar[] {
  return dates.map((date) => {
    const held = facts.filter((fact) => fact.date === date && fact.held !== false);
    if (!held.length) return { date, state: "rest" as const, present: 0, expected: 0 };
    return dayBarFromFacts(date, held);
  });
}

function dayBarFromFacts(date: string, held: PresenceFact[]): DayPresenceBar {
  let present = 0;
  let expected = 0;
  for (const fact of held) {
    if (fact.excused) continue;
    expected += 1;
    if (!fact.absent) present += 1;
  }
  if (expected === 0) return { date, state: "rest", present: 0, expected: 0 };
  return { date, state: present === expected ? "present" : present === 0 ? "absent" : "present", present, expected };
}

/** Presence ratio for one learner in a fact list (official presenceLines rule). */
export function presenceForLearner(facts: PresenceFact[], learnerId: string): { present: number; total: number; percent: number | null } {
  const line = presenceLines(facts).find((item) => item.learnerId === learnerId);
  if (!line || line.total === 0) return { present: 0, total: 0, percent: null };
  return { present: line.present, total: line.total, percent: Math.round((line.present / line.total) * 100) };
}

export function parseStatsPeriod(value: string | undefined | null): StatsPeriod {
  return value === "week7" ? "week7" : "month";
}

/** Short day label for chart ticks, e.g. « 1 déc. » / « 1 دجنبر ». */
export function shortDayLabel(iso: string, locale: "ar" | "fr"): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : "fr-MA", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** Month + year for an estimated end, e.g. « févr. 2028 ». */
export function shortMonthLabel(iso: string, locale: "ar" | "fr"): string {
  const [year, month] = iso.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : "fr-MA", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

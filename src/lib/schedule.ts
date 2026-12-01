/** Centre configuration helpers (EX-08). Weekdays: 0 = Sunday … 6 = Saturday (Date.getUTCDay). */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export function parseWeekdays(values: unknown[]): number[] {
  const days = new Set<number>();
  for (const value of values) {
    const day = Number(value);
    if (Number.isInteger(day) && day >= 0 && day <= 6) days.add(day);
  }
  return [...days].sort((a, b) => a - b);
}

/** Rest day: a weekly rest day of the centre, or one of its specific rest dates. */
export function isRestDay(iso: string, restWeekdays: number[], restDates: string[]): boolean {
  if (restDates.includes(iso)) return true;
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return restWeekdays.includes(day);
}

/** Working days in a week, given the weekly rest days. */
export function workingDaysPerWeek(restWeekdays: number[]): number {
  return 7 - parseWeekdays(restWeekdays).length;
}

/** Planned meetings per week: null (every day) = every working day; N capped at the working days. */
export function plannedPerWeek(perWeek: number | null, restWeekdays: number[]): number {
  const working = workingDaysPerWeek(restWeekdays);
  if (perWeek == null) return working;
  return Math.min(perWeek, working);
}

/** Frequency from a form value: "" or "daily" = every day (null), "1".."7" = N times a week. */
export function parseFrequency(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 7 ? n : null;
}

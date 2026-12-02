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

export type WeekSlot = { weekday: number; start: string; end: string };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export function normalizeTime(value: string): string {
  const match = TIME.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : value;
}

/** Build slots from the 7-checkbox form (weekday / start_time / end_time, repeated). */
export function slotsFromFields(weekdays: string[], starts: string[], ends: string[]): WeekSlot[] {
  const slots: WeekSlot[] = [];
  for (let index = 0; index < weekdays.length; index += 1) {
    const weekday = Number(weekdays[index]);
    const start = normalizeTime(starts[index] ?? "");
    const end = normalizeTime(ends[index] ?? "");
    if (!start || !end) continue;
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !TIME.test(start) || !TIME.test(end) || end <= start) {
      throw new Error("invalid");
    }
    slots.push({ weekday, start, end });
  }
  return slots.sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
}

/** Group existing slots by weekday for the checkbox editor (several times on the same day are kept). */
export function slotsByWeekday(slots: WeekSlot[]): { weekday: number; checked: boolean; times: { start: string; end: string }[] }[] {
  return WEEKDAYS.map((weekday) => {
    const times = slots.filter((slot) => slot.weekday === weekday).map((slot) => ({ start: normalizeTime(slot.start), end: normalizeTime(slot.end) }));
    return { weekday, checked: times.length > 0, times: times.length ? times : [{ start: "09:00", end: "10:30" }] };
  });
}

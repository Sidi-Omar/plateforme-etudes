import { isRestDay } from "@/lib/schedule";

/**
 * 1.6.0: sessions to regularise. From each circle's weekly schedule (weekdays only, the time is ignored), the dates
 * of the chosen month that should have had a session, from the 1st up to today included, minus the centre's rest
 * days and rest dates, and never before the circle was created. A date is proposed when it has no session
 * (« missing ») or a session that is neither cancelled nor held (« empty »: no attendance mark, no active
 * recitation — the presence rule). A circle without schedule gets nothing and is reported apart.
 * 1.7.0: also counts, per circle, the planned dates (cancelled ones excluded: a cancellation is not an omission) and
 * those held, for the « faites / prévues » percentage of the Séances page.
 * Pure: the caller loads the rows; nothing is created here.
 */
export type ProposedCircle = {
  id: string;
  createdOn: string;
  weekdays: number[];
  restWeekdays: number[];
  restDates: string[];
};

export type ProposedSessionRow = { groupId: string; date: string; held: boolean; cancelled: boolean };

export type ProposedLine = { date: string; state: "missing" | "empty" };

export type CircleStats = { planned: number; done: number };

export type ProposedResult = {
  byCircle: Map<string, ProposedLine[]>;
  stats: Map<string, CircleStats>;
  withoutSchedule: string[];
  total: number;
};

function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function monthLast(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

export function proposedSessions(input: {
  month: string;
  today: string;
  circles: ProposedCircle[];
  sessions: ProposedSessionRow[];
}): ProposedResult {
  const byCircle = new Map<string, ProposedLine[]>();
  const stats = new Map<string, CircleStats>();
  const withoutSchedule: string[] = [];
  let total = 0;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) return { byCircle, stats, withoutSchedule, total };
  const first = `${input.month}-01`;
  const last = monthLast(input.month) < input.today ? monthLast(input.month) : input.today;
  const sessionAt = new Map(input.sessions.map((row) => [`${row.groupId}|${row.date}`, row]));
  for (const circle of input.circles) {
    const count: CircleStats = { planned: 0, done: 0 };
    stats.set(circle.id, count);
    if (circle.weekdays.length === 0) {
      withoutSchedule.push(circle.id);
      continue;
    }
    const lines: ProposedLine[] = [];
    const start = circle.createdOn > first ? circle.createdOn : first;
    for (let day = start; day <= last; day = nextDay(day)) {
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      if (!circle.weekdays.includes(weekday) || isRestDay(day, circle.restWeekdays, circle.restDates)) continue;
      const session = sessionAt.get(`${circle.id}|${day}`);
      if (session?.cancelled) continue;
      count.planned += 1;
      if (!session) lines.push({ date: day, state: "missing" });
      else if (!session.held) lines.push({ date: day, state: "empty" });
      else count.done += 1;
    }
    if (lines.length) {
      byCircle.set(circle.id, lines);
      total += lines.length;
    }
  }
  return { byCircle, stats, withoutSchedule, total };
}

/** Rounded « faites / prévues » percentage; null when nothing was planned. */
export function donePercent(stats: CircleStats): number | null {
  return stats.planned ? Math.round((stats.done / stats.planned) * 100) : null;
}

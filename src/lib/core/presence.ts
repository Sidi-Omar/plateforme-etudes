/**
 * 1.2.3 presence: one row per (learner, entered session day) in the learner's circle.
 * One rule, shared with attendanceRate() (attendance.ts):
 *   - present and late count as present;
 *   - excused stays out of the count;
 *   - a session nobody entered anything in (no attendance mark, no recitation) is not counted;
 *   - a member who was not marked absent in an entered session is present (the sheet only asks to mark absents).
 * Rest days (weekly days and dates set in the centre settings) are excluded by the query, not here.
 */
export type PresenceFact = {
  learnerId: string;
  date: string;
  absent: boolean;
  /** Marked excused: not counted, like attendanceRate(). */
  excused?: boolean;
  /** Attendance or a recitation was entered for that session. A session nobody touched is not counted. Default true. */
  held?: boolean;
  sessionId?: string;
};

export type PresenceLine = { learnerId: string; present: number; total: number };

/**
 * Days with an entered session in the learner's circle, counted once each.
 * A day is present unless the learner was marked absent that day. Excused days and days without entry are not counted.
 */
export function presenceLines(facts: PresenceFact[]): PresenceLine[] {
  const days = new Map<string, Map<string, boolean>>();
  for (const fact of facts) {
    if (!fact.date || fact.held === false || fact.excused) continue;
    const byDay = days.get(fact.learnerId) ?? new Map<string, boolean>();
    byDay.set(fact.date, (byDay.get(fact.date) ?? false) || fact.absent);
    days.set(fact.learnerId, byDay);
  }
  return [...days.entries()].map(([learnerId, byDay]) => {
    let present = 0;
    for (const absent of byDay.values()) if (!absent) present += 1;
    return { learnerId, present, total: byDay.size };
  });
}

/** Least present first; ties by number of counted days, then by id for a stable order. */
export function sortByPresence<T extends PresenceLine>(lines: T[]): T[] {
  return [...lines].sort((a, b) => a.present * b.total - b.present * a.total || b.total - a.total || a.learnerId.localeCompare(b.learnerId));
}

/** Mean of each learner's rate, as a whole percentage; null when nobody has a counted day. */
export function averagePresence(lines: PresenceLine[]): number | null {
  const counted = lines.filter((line) => line.total > 0);
  if (!counted.length) return null;
  const sum = counted.reduce((total, line) => total + line.present / line.total, 0);
  return Math.round((sum / counted.length) * 100);
}

export function presenceRatio(line: { present: number; total: number }): string {
  return `${line.present}/${line.total}`;
}

/**
 * Absents of each entered session, with exactly the rule of presenceLines:
 * a session nobody entered anything in is left out; a member marked absent is listed.
 * Sessions keep their first-seen order (the facts come sorted by date).
 */
export function sessionAbsences(facts: PresenceFact[]): { sessionId: string; date: string; learnerIds: string[] }[] {
  const sessions = new Map<string, { sessionId: string; date: string; learnerIds: string[] }>();
  for (const fact of facts) {
    if (!fact.date || fact.held === false || !fact.sessionId) continue;
    const entry = sessions.get(fact.sessionId) ?? { sessionId: fact.sessionId, date: fact.date, learnerIds: [] };
    if (fact.absent && !entry.learnerIds.includes(fact.learnerId)) entry.learnerIds.push(fact.learnerId);
    sessions.set(fact.sessionId, entry);
  }
  return [...sessions.values()];
}

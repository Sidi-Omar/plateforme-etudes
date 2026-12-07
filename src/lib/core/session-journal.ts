import type { PresenceFact } from "./presence";

/**
 * 1.6.6: journal of the sessions of the last days, for the personal link (« Avancement »): one entry per session
 * date, newest first, with the presence and what was recited that day. Pure, read-only.
 */
/** `unmarked`: the session was held but nothing was entered for this learner. */
export type JournalStatus = "present" | "late" | "absent" | "excused" | "unmarked";

export type JournalDay<R> = { date: string; status: JournalStatus; recitations: R[] };

export function sessionJournal<R extends { on: string; kind: string }>(
  presence: (PresenceFact & { mark?: string | null })[],
  recitations: R[],
  since: string,
  today: string,
): JournalDay<R>[] {
  const days = new Map<string, JournalDay<R>>();
  const inWindow = (date: string) => date >= since && date <= today;
  for (const fact of presence) {
    if (fact.held === false || !inWindow(fact.date)) continue;
    const status: JournalStatus = fact.absent
      ? "absent"
      : fact.excused
        ? "excused"
        : fact.mark === "late"
          ? "late"
          : fact.mark === null
            ? "unmarked"
            : "present";
    days.set(fact.date, { date: fact.date, status, recitations: days.get(fact.date)?.recitations ?? [] });
  }
  for (const record of recitations) {
    if (!record.on || !inWindow(record.on)) continue;
    // A recitation means the learner was there, even when no presence was marked.
    const day: JournalDay<R> = days.get(record.on) ?? { date: record.on, status: "present", recitations: [] };
    if (day.status === "unmarked") day.status = "present";
    day.recitations.push(record);
    days.set(record.on, day);
  }
  const order = (kind: string) => (kind === "new" ? 0 : 1);
  return [...days.values()]
    .map((day) => ({ ...day, recitations: [...day.recitations].sort((a, b) => order(a.kind) - order(b.kind)) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

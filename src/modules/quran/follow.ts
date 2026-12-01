import { portionHizbs, sixteenthSet, type Portion } from "./evaluation";

export type FollowFact = {
  on: string;
  kind: string;
  validates: boolean;
  portion: Portion;
};

export type HizbMemory = {
  hizb: number;
  memorizedOn: string;
  revisedOn: string | null;
};

export function daysBefore(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/** First validating new memorization, and the latest revision, for each hizb the portion overlaps. */
export function hizbMemories(facts: FollowFact[]): HizbMemory[] {
  const memorized = new Map<number, string>();
  const revised = new Map<number, string>();
  const ordered = [...facts].sort((a, b) => a.on.localeCompare(b.on));
  for (const fact of ordered) {
    if (fact.portion.mode !== "athman") continue;
    const hizbs = portionHizbs(fact.portion);
    if (fact.kind === "new" && fact.validates) {
      for (const hizb of hizbs) {
        if (!memorized.has(hizb)) memorized.set(hizb, fact.on);
      }
    }
    if (fact.kind === "revision") {
      for (const hizb of hizbs) revised.set(hizb, fact.on);
    }
  }
  return [...memorized.entries()]
    .map(([hizb, memorizedOn]) => ({
      hizb,
      memorizedOn,
      revisedOn: revised.get(hizb) ?? null,
    }))
    .sort((a, b) => a.hizb - b.hizb);
}

/** A hizb is stale when its last revision, or its memorization if it was never revised, is at least `staleDays` before today. */
export function staleHizbs(memories: HizbMemory[], today: string, staleDays: number): { hizb: number; since: string }[] {
  const cutoff = daysBefore(today, staleDays);
  return memories
    .map((item) => ({ hizb: item.hizb, since: item.revisedOn ?? item.memorizedOn }))
    .filter((item) => item.since <= cutoff)
    .sort((a, b) => a.hizb - b.hizb);
}

/** How many of the latest sessions are marked absent. Present, late, and excused break the run. */
export function currentAbsenceStreak(marks: { on: string; status: string }[]): number {
  const ordered = [...marks].sort((a, b) => a.on.localeCompare(b.on));
  let streak = 0;
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    if (ordered[index].status !== "absent") break;
    streak += 1;
  }
  return streak;
}

export function strugglingFlags(input: {
  redo: number;
  evaluations: number;
  absences: number;
  countedAttendance: number;
  redoPercent: number;
  absencePercent: number;
}): { redoRatio: number | null; absenceRatio: number | null; struggling: boolean } {
  const redoRatio = input.evaluations > 0 ? input.redo / input.evaluations : null;
  const absenceRatio = input.countedAttendance > 0 ? input.absences / input.countedAttendance : null;
  const struggling =
    (redoRatio != null && redoRatio * 100 > input.redoPercent) ||
    (absenceRatio != null && absenceRatio * 100 > input.absencePercent);
  return { redoRatio, absenceRatio, struggling };
}

export function addedSixteenths(portion: Portion): number {
  if (portion.mode !== "athman") return 0;
  return sixteenthSet(portion).length;
}

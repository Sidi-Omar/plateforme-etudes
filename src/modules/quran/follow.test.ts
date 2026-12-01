import { describe, expect, it } from "vitest";
import { currentAbsenceStreak, hizbMemories, staleHizbs, strugglingFlags, type FollowFact } from "./follow";

function fact(on: string, kind: string, end: number, validates = true): FollowFact {
  return {
    on,
    kind,
    validates,
    portion: { mode: "athman", denominator: 8, start: 1, end },
  };
}

describe("stale hizbs", () => {
  const memories = hizbMemories([
    fact("2026-09-01", "new", 16),
    fact("2026-10-01", "revision", 8),
    fact("2026-09-20", "new", 24, false),
  ]);

  it("remembers the first validating new memorization and the latest revision", () => {
    expect(memories.map((item) => item.hizb)).toEqual([1, 2]);
    expect(memories[0]).toMatchObject({ memorizedOn: "2026-09-01", revisedOn: "2026-10-01" });
    expect(memories[1]).toMatchObject({ memorizedOn: "2026-09-01", revisedOn: null });
  });

  it("uses the center delay and ignores a recent revision", () => {
    expect(staleHizbs(memories, "2026-10-24", 30).map((item) => item.hizb)).toEqual([2]);
    expect(staleHizbs(memories, "2026-10-24", 10).map((item) => item.hizb)).toEqual([1, 2]);
    expect(staleHizbs(memories, "2026-10-24", 60)).toEqual([]);
  });
});

describe("absence streak and struggling learners", () => {
  it("counts only the current run of absences", () => {
    expect(
      currentAbsenceStreak([
        { on: "2026-10-01", status: "absent" },
        { on: "2026-10-02", status: "absent" },
        { on: "2026-10-03", status: "present" },
        { on: "2026-10-04", status: "excused" },
        { on: "2026-10-05", status: "absent" },
        { on: "2026-10-06", status: "late" },
        { on: "2026-10-07", status: "absent" },
        { on: "2026-10-08", status: "absent" },
        { on: "2026-10-09", status: "absent" },
      ]),
    ).toBe(3);
    expect(currentAbsenceStreak([{ on: "2026-10-09", status: "present" }])).toBe(0);
  });

  it("flags a learner only above the center thresholds", () => {
    const high = strugglingFlags({
      redo: 2,
      evaluations: 4,
      absences: 1,
      countedAttendance: 4,
      redoPercent: 40,
      absencePercent: 30,
    });
    expect(high.struggling).toBe(true);
    expect(high.absenceRatio).toBeCloseTo(0.25);
    const calm = strugglingFlags({
      redo: 1,
      evaluations: 4,
      absences: 1,
      countedAttendance: 4,
      redoPercent: 40,
      absencePercent: 30,
    });
    expect(calm.struggling).toBe(false);
    expect(strugglingFlags({ redo: 0, evaluations: 0, absences: 0, countedAttendance: 0, redoPercent: 30, absencePercent: 30 }).struggling).toBe(
      false,
    );
  });
});

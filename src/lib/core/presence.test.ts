import { describe, expect, it } from "vitest";
import { attendanceRate, type AttendanceStatus } from "./attendance";
import { averagePresence, countSessionPresence, presenceLines, presenceRatio, sessionAbsences, sessionIsHeld, sortByPresence } from "./presence";

describe("presence 1.2.3", () => {
  it("counts entered days, not marked absent = present", () => {
    const lines = presenceLines([
      { learnerId: "a", date: "2026-11-02", absent: false },
      { learnerId: "a", date: "2026-11-03", absent: true },
      { learnerId: "a", date: "2026-11-04", absent: false },
    ]);
    expect(lines).toEqual([{ learnerId: "a", present: 2, total: 3 }]);
    expect(presenceRatio(lines[0])).toBe("2/3");
  });

  it("a session nobody entered anything in is not counted (no 100 % out of thin air)", () => {
    const empty = Array.from({ length: 10 }, (_, index) => ({ learnerId: `E${index}`, date: "2026-11-10", absent: false, held: false }));
    expect(presenceLines(empty)).toEqual([]);
    expect(averagePresence(presenceLines(empty))).toBeNull();
  });

  it("an excused day stays out of the count, like attendanceRate", () => {
    const lines = presenceLines([
      { learnerId: "a", date: "2026-11-02", absent: false },
      { learnerId: "a", date: "2026-11-03", absent: false, excused: true },
      { learnerId: "a", date: "2026-11-04", absent: true },
    ]);
    expect(lines).toEqual([{ learnerId: "a", present: 1, total: 2 }]);
  });

  it("a learner only excused has no line", () => {
    expect(presenceLines([{ learnerId: "a", date: "2026-11-03", absent: false, excused: true }])).toEqual([]);
  });

  it("two sessions the same day count once, absent if marked absent in one", () => {
    const lines = presenceLines([
      { learnerId: "a", date: "2026-11-02", absent: false },
      { learnerId: "a", date: "2026-11-02", absent: true },
    ]);
    expect(lines[0]).toEqual({ learnerId: "a", present: 0, total: 1 });
  });

  it("sorts least present first and averages rates", () => {
    const lines = [
      { learnerId: "a", present: 22, total: 24 },
      { learnerId: "b", present: 15, total: 26 },
      { learnerId: "c", present: 24, total: 24 },
    ];
    expect(sortByPresence(lines).map((line) => line.learnerId)).toEqual(["b", "a", "c"]);
    expect(averagePresence(lines)).toBe(Math.round(((22 / 24 + 15 / 26 + 1) / 3) * 100));
    expect(averagePresence([])).toBeNull();
  });

  it("gives the same rate as attendanceRate on the same marks (late = present, excused out)", () => {
    const marks: AttendanceStatus[] = ["present", "late", "excused", "absent", "present"];
    const facts = marks.map((status, index) => ({
      learnerId: "a",
      date: `2026-11-${String(2 + index).padStart(2, "0")}`,
      absent: status === "absent",
      excused: status === "excused",
    }));
    const [line] = presenceLines(facts);
    expect(line.present / line.total).toBeCloseTo(attendanceRate(marks) ?? -1);
    expect(presenceRatio(line)).toBe("3/4");
  });
});

describe("absents par séance 1.2.3", () => {
  // Cas réel Wa Yabka Alathar : 10 membres, séance du 17/11 sans absent, séance du 18/11 avec 3 absents.
  const members = Array.from({ length: 10 }, (_, index) => `L${index + 1}`);
  const facts = [
    ...members.map((learnerId) => ({ learnerId, date: "2026-11-17", absent: false, sessionId: "S17" })),
    ...members.map((learnerId, index) => ({ learnerId, date: "2026-11-18", absent: index < 3, sessionId: "S18" })),
    // Séance ouverte mais où rien n'a été saisi : exclue des deux vues.
    ...members.map((learnerId) => ({ learnerId, date: "2026-11-19", absent: false, held: false, sessionId: "S19" })),
  ];

  it("liste les 3 absents du 18/11 et ignore la séance où rien n'a été saisi", () => {
    expect(sessionAbsences(facts)).toEqual([
      { sessionId: "S17", date: "2026-11-17", learnerIds: [] },
      { sessionId: "S18", date: "2026-11-18", learnerIds: ["L1", "L2", "L3"] },
    ]);
  });

  it("compte autant d'absents que la vue Présence en déduit", () => {
    const fromPresence = presenceLines(facts).reduce((sum, line) => sum + line.total - line.present, 0);
    const fromAbsents = sessionAbsences(facts).reduce((sum, session) => sum + session.learnerIds.length, 0);
    expect(fromAbsents).toBe(3);
    expect(fromAbsents).toBe(fromPresence);
  });
});

describe("présences par séance 1.3.1a", () => {
  it("5 élèves actives, 3 lignes present, 0 absent/excused => 5 présentes, 0 absente", () => {
    const members = [
      { attendance: "present" },
      { attendance: "present" },
      { attendance: "present" },
      { attendance: null },
      { attendance: null },
    ];
    expect(sessionIsHeld({ members })).toBe(true);
    expect(countSessionPresence(members, { held: true })).toEqual({ present: 5, absent: 0 });
  });

  it("ignore une séance non tenue ou annulée, et sort l'excusée du compte", () => {
    const members = [
      { attendance: "present" },
      { attendance: "absent" },
      { attendance: "excused" },
      { attendance: null },
    ];
    expect(countSessionPresence(members, { held: false })).toEqual({ present: 0, absent: 0 });
    expect(countSessionPresence(members, { held: true, cancelled: true })).toEqual({ present: 0, absent: 0 });
    expect(countSessionPresence(members, { held: true })).toEqual({ present: 2, absent: 1 });
  });
});

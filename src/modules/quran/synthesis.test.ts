import { describe, expect, it } from "vitest";
import { hizbRangeLabel, sessionPresence, sessionSynthesis, wholeHizbs } from "./synthesis";

const grades = [
  { id: "tb", labelFr: "Très bien", labelAr: "حسن جدا", value: 4, validates: true },
  { id: "b", labelFr: "Bien", labelAr: "حسن", value: 3, validates: true },
  { id: "p", labelFr: "Passable", labelAr: "مقبول", value: 2, validates: true },
  { id: "r", labelFr: "À revoir", labelAr: "يعاد", value: 1, validates: false },
];
const base = { fullName: "", fullNameAr: "", pendingJoin: null as string | null, todayCount: 0, todayPassages: [] as never[] };

describe("presence correction 1.2.3", () => {
  it("an explicit mark wins both ways", () => {
    expect(sessionPresence({ attendance: "absent", todayCount: 2 })).toBe("absent");
    expect(sessionPresence({ attendance: "present", todayCount: 0 })).toBe("present");
    expect(sessionPresence({ attendance: "late", todayCount: 0 })).toBe("present");
    expect(sessionPresence({ attendance: null, todayCount: 1 })).toBe("present");
    expect(sessionPresence({ attendance: null, todayCount: 0 })).toBe("pending");
  });
});

describe("session synthesis 1.2.3", () => {
  it("whole hizbs give a range, parts keep the recitation line", () => {
    expect(wholeHizbs({ mode: "athman", denominator: 8, start: 17, end: 24 })).toEqual([3, 3]);
    expect(wholeHizbs({ mode: "athman", denominator: 8, start: 17, end: 40 })).toEqual([3, 5]);
    expect(wholeHizbs({ mode: "athman", denominator: 4, start: 45, end: 45 })).toBeNull();
    expect(hizbRangeLabel(3, 5, "fr")).toBe("Hizb 3 (سيقول السفهاء من) → Hizb 5 (تلك الرسل فضلنا)");
    expect(hizbRangeLabel(7, 7, "ar")).toBe("الحزب 7 (لن تنالوا البر)");
  });

  it("four lists: new, revision (consecutive hizbs merged), present, absent", () => {
    const s = sessionSynthesis(
      [
        { ...base, id: "a", attendance: "present", todayCount: 1, todayPassages: [{ kind: "new", gradeId: "b", portion: { mode: "athman", denominator: 4, start: 45, end: 45 } }] },
        {
          ...base,
          id: "b",
          attendance: "present",
          todayCount: 3,
          todayPassages: [
            { kind: "revision", gradeId: "tb", portion: { mode: "athman", denominator: 8, start: 25, end: 32 } },
            { kind: "revision", gradeId: "tb", portion: { mode: "athman", denominator: 8, start: 17, end: 24 } },
            { kind: "revision", gradeId: "tb", portion: { mode: "athman", denominator: 8, start: 33, end: 40 } },
          ],
        },
        { ...base, id: "c", attendance: "absent" },
        { ...base, id: "d", attendance: null },
        { ...base, id: "e", attendance: null, pendingJoin: "2026-12-01" },
      ] as never,
      grades,
      "fr",
    );
    expect(s.total).toBe(4);
    expect(s.memorized.map((row) => row.id)).toEqual(["a"]);
    expect(s.memorized[0].items[0]).toMatchObject({ text: "Hizb 12 (قال رجلن من), 1/4 n°1", note: "Bien", tone: "good" });
    expect(s.revised[0].items).toEqual([{ text: "Hizb 3 (سيقول السفهاء من) → Hizb 5 (تلك الرسل فضلنا)", note: "Très bien", tone: "top" }]);
    expect(s.present.map((row) => row.id)).toEqual(["a", "b", "d"]);
    expect(s.absent.map((row) => row.id)).toEqual(["c"]);
  });
});

describe("présences synthèse 1.3.1a", () => {
  it("5 élèves actives, 3 présentes saisies, 0 absente/excusée => 5 présentes, 0 absente", () => {
    const learners = [
      { ...base, id: "1", attendance: "present" as const },
      { ...base, id: "2", attendance: "present" as const },
      { ...base, id: "3", attendance: "late" as const },
      { ...base, id: "4", attendance: null },
      { ...base, id: "5", attendance: null },
    ];
    const s = sessionSynthesis(learners as never, grades, "fr");
    expect(s.total).toBe(5);
    expect(s.present.map((row) => row.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(s.absent).toEqual([]);
  });

  it("une séance annulée ou sans saisie ne range personne en présente ni en absente", () => {
    const learners = [
      { ...base, id: "1", attendance: null },
      { ...base, id: "2", attendance: null },
    ];
    const empty = sessionSynthesis(learners as never, grades, "fr");
    expect(empty.present).toEqual([]);
    expect(empty.absent).toEqual([]);
    const cancelled = sessionSynthesis(
      [{ ...base, id: "1", attendance: "present" as const }, { ...base, id: "2", attendance: "absent" as const }] as never,
      grades,
      "fr",
      { cancelled: true },
    );
    expect(cancelled.present).toEqual([]);
    expect(cancelled.absent).toEqual([]);
  });
});

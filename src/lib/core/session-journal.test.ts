import { describe, expect, it } from "vitest";
import { sessionJournal } from "./session-journal";

const fact = (date: string, extra: Partial<{ held: boolean; absent: boolean; excused: boolean }> = {}) => ({
  learnerId: "self",
  date,
  sessionId: `s-${date}`,
  held: true,
  absent: false,
  excused: false,
  ...extra,
});

describe("session journal (last 30 days)", () => {
  it("lists each session newest first with its presence and recitations, new before revision", () => {
    const journal = sessionJournal(
      [fact("2026-11-21"), fact("2026-11-19", { absent: true }), fact("2026-11-18"), fact("2026-11-17", { excused: true })],
      [
        { on: "2026-11-21", kind: "revision", id: "r" },
        { on: "2026-11-21", kind: "new", id: "n" },
      ],
      "2026-11-08",
      "2026-12-07",
    );
    expect(journal.map((day) => [day.date, day.status, day.recitations.map((item) => item.id)])).toEqual([
      ["2026-11-21", "present", ["n", "r"]],
      ["2026-11-19", "absent", []],
      ["2026-11-18", "present", []],
      ["2026-11-17", "excused", []],
    ]);
  });

  it("keeps only the window, skips sessions not held, and counts a recitation without presence as present", () => {
    const journal = sessionJournal(
      [fact("2026-11-01"), fact("2026-11-20", { held: false }), fact("2026-12-08")],
      [
        { on: "2026-11-25", kind: "new", id: "a" },
        { on: "2026-10-30", kind: "revision", id: "old" },
      ],
      "2026-11-08",
      "2026-12-07",
    );
    expect(journal).toEqual([{ date: "2026-11-25", status: "present", recitations: [{ on: "2026-11-25", kind: "new", id: "a" }] }]);
  });

  it("tells late and unmarked apart; a recitation turns an unmarked session into present", () => {
    const journal = sessionJournal(
      [
        { ...fact("2026-12-05"), mark: "late" },
        { ...fact("2026-11-21"), mark: null },
        { ...fact("2026-11-14"), mark: null },
        { ...fact("2026-11-09"), mark: "present" },
      ],
      [{ on: "2026-11-14", kind: "revision", id: "r" }],
      "2026-11-08",
      "2026-12-07",
    );
    expect(journal.map((day) => [day.date, day.status])).toEqual([
      ["2026-12-05", "late"],
      ["2026-11-21", "unmarked"],
      ["2026-11-14", "present"],
      ["2026-11-09", "present"],
    ]);
  });

  it("is empty without sessions in the window", () => {
    expect(sessionJournal([], [], "2026-11-08", "2026-12-07")).toEqual([]);
  });
});

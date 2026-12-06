import { describe, expect, it } from "vitest";
import { donePercent, proposedSessions, type ProposedCircle } from "./proposed-sessions";

// Fixed dates only. March 2026: the 1st is a Sunday. Circle meets on Monday (1) and Wednesday (3).
const circle = (over: Partial<ProposedCircle> = {}): ProposedCircle => ({
  id: "c1",
  createdOn: "2026-01-01",
  weekdays: [1, 3],
  restWeekdays: [0],
  restDates: [],
  ...over,
});
const dates = (result: ReturnType<typeof proposedSessions>, id = "c1") => (result.byCircle.get(id) ?? []).map((line) => line.date);

describe("proposedSessions", () => {
  it("lists every Monday and Wednesday of a past month", () => {
    const result = proposedSessions({ month: "2026-03", today: "2026-05-10", circles: [circle()], sessions: [] });
    expect(dates(result)).toEqual([
      "2026-03-02", "2026-03-04", "2026-03-09", "2026-03-11", "2026-03-16", "2026-03-18",
      "2026-03-23", "2026-03-25", "2026-03-30",
    ]);
    expect(result.total).toBe(9);
  });

  it("skips weekly rest days and rest dates", () => {
    const result = proposedSessions({
      month: "2026-03",
      today: "2026-03-31",
      circles: [circle({ restWeekdays: [0, 3], restDates: ["2026-03-09"] })],
      sessions: [],
    });
    expect(dates(result)).toEqual(["2026-03-02", "2026-03-16", "2026-03-23", "2026-03-30"]);
  });

  it("proposes an empty session, not a held or cancelled one", () => {
    const result = proposedSessions({
      month: "2026-03",
      today: "2026-03-09",
      circles: [circle()],
      sessions: [
        { groupId: "c1", date: "2026-03-02", held: true, cancelled: false },
        { groupId: "c1", date: "2026-03-04", held: false, cancelled: false },
        { groupId: "c1", date: "2026-03-09", held: false, cancelled: true },
      ],
    });
    expect(result.byCircle.get("c1")).toEqual([{ date: "2026-03-04", state: "empty" }]);
    // The cancelled 9 March is not planned: 2 planned, 1 held → 50 %.
    expect(result.stats.get("c1")).toEqual({ planned: 2, done: 1 });
    expect(donePercent(result.stats.get("c1")!)).toBe(50);
    expect(donePercent({ planned: 0, done: 0 })).toBeNull();
  });

  it("stops at today in the current month and gives nothing for a future month", () => {
    expect(dates(proposedSessions({ month: "2026-03", today: "2026-03-04", circles: [circle()], sessions: [] }))).toEqual([
      "2026-03-02",
      "2026-03-04",
    ]);
    expect(proposedSessions({ month: "2026-04", today: "2026-03-20", circles: [circle()], sessions: [] }).total).toBe(0);
  });

  it("reports a circle without schedule and starts a new circle on its creation day", () => {
    const result = proposedSessions({
      month: "2026-03",
      today: "2026-03-31",
      circles: [circle({ id: "empty", weekdays: [] }), circle({ id: "new", createdOn: "2026-03-20" })],
      sessions: [],
    });
    expect(result.withoutSchedule).toEqual(["empty"]);
    expect(dates(result, "new")).toEqual(["2026-03-23", "2026-03-25", "2026-03-30"]);
  });
});

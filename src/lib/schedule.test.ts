import { describe, expect, it } from "vitest";
import { isRestDay, parseFrequency, parseWeekdays, plannedPerWeek, slotsByWeekday, slotsFromFields, workingDaysPerWeek } from "./schedule";

describe("centre configuration (EX-08)", () => {
  it("reads weekly rest days", () => {
    expect(parseWeekdays(["0", "5", "x", "9", "0"])).toEqual([0, 5]);
  });
  it("knows a rest day: weekday or specific date", () => {
    expect(isRestDay("2026-11-15", [0], [])).toBe(true); // Sunday
    expect(isRestDay("2026-11-16", [0], [])).toBe(false);
    expect(isRestDay("2026-11-18", [0], ["2026-11-18"])).toBe(true);
  });
  it("plans every day except rest days, or N times a week", () => {
    expect(workingDaysPerWeek([0])).toBe(6);
    expect(plannedPerWeek(null, [0])).toBe(6);
    expect(plannedPerWeek(3, [0])).toBe(3);
    expect(plannedPerWeek(7, [0, 5])).toBe(5);
    expect(parseFrequency("daily")).toBeNull();
    expect(parseFrequency("2")).toBe(2);
  });
});

describe("Req-30.b session day checkboxes", () => {
  it("parses checked days with their own times and keeps two slots on the same day", () => {
    const slots = slotsFromFields(
      ["1", "1", "6"],
      ["09:00", "17:00", "09:00:00"],
      ["10:30", "18:30", "10:30:00"],
    );
    expect(slots).toEqual([
      { weekday: 1, start: "09:00", end: "10:30" },
      { weekday: 1, start: "17:00", end: "18:30" },
      { weekday: 6, start: "09:00", end: "10:30" },
    ]);
    const days = slotsByWeekday(slots);
    expect(days[1].checked).toBe(true);
    expect(days[1].times).toHaveLength(2);
    expect(days[6].checked).toBe(true);
    expect(days[0].checked).toBe(false);
  });

  it("rejects an inverted time range", () => {
    expect(() => slotsFromFields(["2"], ["18:00"], ["17:00"])).toThrow("invalid");
  });
});

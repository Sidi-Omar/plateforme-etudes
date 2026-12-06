import { describe, expect, it } from "vitest";
import { datesBetween, restPeriods } from "./rest-days";

describe("rest days", () => {
  it("groups consecutive dates with the same label into one period", () => {
    const periods = restPeriods([
      { id: "c", onDate: "2026-12-22", label: "Vacances" },
      { id: "a", onDate: "2026-12-20", label: "Vacances" },
      { id: "b", onDate: "2026-12-21", label: "Vacances" },
      { id: "d", onDate: "2027-01-01", label: null },
      { id: "e", onDate: "2026-12-23", label: "Autre" },
    ]);
    expect(periods).toEqual([
      { from: "2026-12-20", to: "2026-12-22", label: "Vacances", ids: ["a", "b", "c"], days: 3 },
      { from: "2026-12-23", to: "2026-12-23", label: "Autre", ids: ["e"], days: 1 },
      { from: "2027-01-01", to: "2027-01-01", label: null, ids: ["d"], days: 1 },
    ]);
  });

  it("lists the days of a range, across months, and refuses a reversed one", () => {
    expect(datesBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(datesBetween("2026-12-05", "2026-12-05")).toEqual(["2026-12-05"]);
    expect(datesBetween("2026-12-05", "2026-12-01")).toEqual([]);
    expect(datesBetween("2026-01-01", "2027-12-31")).toHaveLength(366);
  });
});

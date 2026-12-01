import { describe, expect, it } from "vitest";
import { allocateAmount, sumRemainders, unpaidHousehold, unpaidIndividual } from "./billing";

describe("unpaid months", () => {
  it("bills each month from enrollment through the as-of month", () => {
    const lines = unpaidIndividual({
      learnerId: "l1",
      monthlyFeeMad: 200,
      enrollmentDate: "2026-09-15",
      leftOn: null,
      asOf: "2026-10-20",
      payments: [],
    });
    expect(lines.map((line) => line.month)).toEqual([9, 10]);
    expect(sumRemainders(lines)).toBe(400);
  });

  it("clears a month only up to the amount allocated to that learner", () => {
    const lines = unpaidIndividual({
      learnerId: "l1",
      monthlyFeeMad: 200,
      enrollmentDate: "2026-09-01",
      leftOn: null,
      asOf: "2026-10-20",
      payments: [
        { learnerId: "l1", year: 2026, month: 9, amountMad: 200 },
        { learnerId: "l1", year: 2026, month: 10, amountMad: 50 },
        { learnerId: "other", year: 2026, month: 10, amountMad: 200 },
      ],
    });
    expect(lines).toEqual([
      expect.objectContaining({ month: 10, paidMad: 50, remainderMad: 150 }),
    ]);
  });

  it("stops at the withdrawal month", () => {
    const lines = unpaidIndividual({
      learnerId: "l1",
      monthlyFeeMad: 200,
      enrollmentDate: "2026-09-01",
      leftOn: "2026-09-30",
      asOf: "2026-12-01",
      payments: [],
    });
    expect(lines.map((line) => line.month)).toEqual([9]);
  });

  it("bills a household once for any enrolled sibling and ignores individual payments", () => {
    const lines = unpaidHousehold({
      guardianId: "g1",
      monthlyFeeMad: 300,
      children: [
        { enrollmentDate: "2026-09-01", leftOn: null },
        { enrollmentDate: "2026-10-01", leftOn: null },
      ],
      asOf: "2026-10-20",
      payments: [
        { guardianId: "g1", year: 2026, month: 10, amountMad: 300 },
        { learnerId: "child", year: 2026, month: 9, amountMad: 300 },
      ],
    });
    expect(lines.map((line) => [line.month, line.remainderMad])).toEqual([[9, 300]]);
  });

  it("does not bill a household month after every child has left", () => {
    const lines = unpaidHousehold({
      guardianId: "g1",
      monthlyFeeMad: 300,
      children: [
        { enrollmentDate: "2026-09-01", leftOn: "2026-09-20" },
        { enrollmentDate: "2026-09-01", leftOn: "2026-09-28" },
      ],
      asOf: "2026-11-01",
      payments: [],
    });
    expect(lines.map((line) => line.month)).toEqual([9]);
  });

  it("allocates a partial payment to the oldest months", () => {
    const allocations = allocateAmount(350, [
      { year: 2026, month: 10, remainderMad: 200 },
      { year: 2026, month: 9, remainderMad: 200 },
    ]);
    expect(allocations).toEqual([
      { year: 2026, month: 9, amountMad: 200 },
      { year: 2026, month: 10, amountMad: 150 },
    ]);
  });

  it("rejects an amount above the selected remainder", () => {
    expect(() => allocateAmount(500, [{ year: 2026, month: 10, remainderMad: 200 }])).toThrow(
      "amount_exceeds_due",
    );
  });
});

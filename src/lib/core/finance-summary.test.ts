import { describe, expect, it } from "vitest";
import { financeSummary, type FinanceLearner } from "./finance-summary";

const learner = (id: string, over: Partial<FinanceLearner> = {}): FinanceLearner => ({
  id,
  fullName: id,
  fullNameAr: null,
  status: "active",
  billingMode: "individual",
  guardianId: null,
  feeTierId: null,
  monthlyFeeMad: 100,
  ...over,
});

describe("synthèse financière (1.2.4a)", () => {
  const tiers = [
    { id: "std", labelFr: "Standard", labelAr: null, amountMad: 200 },
    { id: "free", labelFr: "Gratuit", labelAr: null, amountMad: 0 },
  ];
  const learners = [
    learner("a", { feeTierId: "std" }),
    learner("b", { feeTierId: "std" }),
    learner("c", { feeTierId: "free" }),
    learner("d", { billingMode: "household", guardianId: "g" }),
    learner("x", { status: "withdrawn", feeTierId: "std" }),
  ];
  const unpaid = [
    { scope: "individual" as const, learnerId: "b", guardianId: null, year: 2026, month: 10, dueMad: 200, paidMad: 0, remainderMad: 200 },
    { scope: "individual" as const, learnerId: "b", guardianId: null, year: 2026, month: 11, dueMad: 200, paidMad: 50, remainderMad: 150 },
    { scope: "household" as const, learnerId: null, guardianId: "g", year: 2026, month: 11, dueMad: 300, paidMad: 0, remainderMad: 300 },
  ];
  const summary = financeSummary(learners, tiers, unpaid);
  it("compte les apprenants actifs à jour et en retard avec les mois", () => {
    expect(summary.total).toBe(4);
    expect(summary.upToDate.map((l) => l.id)).toEqual(["a", "c"]);
    expect(summary.upToDatePct).toBe(50);
    expect(summary.late.map((l) => [l.id, l.months.length, l.remainderMad])).toEqual([
      ["b", 2, 350],
      ["d", 1, 300],
    ]);
  });
  it("répartit par type de paiement", () => {
    const by = Object.fromEntries(summary.byType.map((g) => [g.key, [g.learners.length, g.pct]]));
    expect(by).toEqual({ std: [2, 50], free: [1, 25], household: [1, 25] });
  });
});

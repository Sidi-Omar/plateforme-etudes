import type { UnpaidLine } from "./billing";

/** 1.2.4a: financial synthesis of the Paiements view, built from the existing unpaid-months calculation. */

export type FinanceLearner = {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  status: string;
  billingMode: string;
  guardianId: string | null;
  feeTierId: string | null;
  monthlyFeeMad: number;
};

export type FinanceTier = { id: string; labelFr: string; labelAr: string | null; amountMad: number };

export type LateLearner = FinanceLearner & { months: { year: number; month: number }[]; remainderMad: number };

export type TypeGroup = {
  /** Tier id, "custom" (free amount) or "household" (paid by the guardian). */
  key: string;
  tier: FinanceTier | null;
  learners: FinanceLearner[];
  pct: number;
};

export type FinanceSummary = {
  total: number;
  upToDate: FinanceLearner[];
  late: LateLearner[];
  upToDatePct: number;
  latePct: number;
  byType: TypeGroup[];
};

export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** Active learners only. A household line makes every child of that guardian billed by household late. */
export function financeSummary(learners: FinanceLearner[], tiers: FinanceTier[], unpaid: UnpaidLine[]): FinanceSummary {
  const active = learners.filter((learner) => learner.status === "active");
  const late: LateLearner[] = [];
  const upToDate: FinanceLearner[] = [];
  for (const learner of active) {
    const household = learner.billingMode === "household" && learner.guardianId;
    const lines = unpaid.filter((line) =>
      household ? line.scope === "household" && line.guardianId === learner.guardianId : line.scope === "individual" && line.learnerId === learner.id,
    );
    const owed = lines.filter((line) => line.remainderMad > 0);
    if (owed.length === 0) {
      upToDate.push(learner);
      continue;
    }
    late.push({
      ...learner,
      months: owed.map((line) => ({ year: line.year, month: line.month })).sort((a, b) => a.year - b.year || a.month - b.month),
      remainderMad: Math.round(owed.reduce((sum, line) => sum + line.remainderMad, 0) * 100) / 100,
    });
  }
  late.sort((a, b) => b.months.length - a.months.length || b.remainderMad - a.remainderMad);
  const groups = new Map<string, TypeGroup>();
  for (const tier of tiers) groups.set(tier.id, { key: tier.id, tier, learners: [], pct: 0 });
  for (const learner of active) {
    const key =
      learner.billingMode === "household" && learner.guardianId
        ? "household"
        : learner.feeTierId && groups.has(learner.feeTierId)
          ? learner.feeTierId
          : "custom";
    const group = groups.get(key) ?? { key, tier: null, learners: [], pct: 0 };
    group.learners.push(learner);
    groups.set(key, group);
  }
  const byType = [...groups.values()]
    .filter((group) => group.tier || group.learners.length > 0)
    .map((group) => ({ ...group, pct: percent(group.learners.length, active.length) }));
  return {
    total: active.length,
    upToDate,
    late,
    upToDatePct: percent(upToDate.length, active.length),
    latePct: percent(late.length, active.length),
    byType,
  };
}

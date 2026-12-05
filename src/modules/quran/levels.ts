import { sixteenthSet, type Portion } from "./evaluation";

export type LevelTier = {
  id: string;
  sortOrder: number;
  minHizbs: number;
  labelFr: string;
  labelAr: string;
};

export type LevelExam = {
  tierId: string;
  gradeValue: number;
};

export type LevelHistory = {
  on: string;
  kind: string;
  validates: boolean;
  portion: Portion;
};

export type LearnerLevel = {
  hizbs: number;
  reached: LevelTier | null;
  validated: LevelTier | null;
  eligible: boolean;
};

const HIZBS = 60;

/** Fully covered hizbs from validating new memorization. A partial hizb does not count. */
export function validatedHizbCount(history: LevelHistory[], before = "9999-12-31"): number {
  const covered = new Set<number>();
  for (const item of history) {
    if (item.on >= before || item.kind !== "new" || !item.validates || item.portion.mode !== "athman") continue;
    for (const unit of sixteenthSet(item.portion)) covered.add(unit);
  }
  let count = 0;
  for (let hizb = 1; hizb <= HIZBS; hizb += 1) {
    const start = (hizb - 1) * 16 + 1;
    const end = hizb * 16;
    let full = true;
    for (let unit = start; unit <= end; unit += 1) {
      if (!covered.has(unit)) {
        full = false;
        break;
      }
    }
    if (full) count += 1;
  }
  return count;
}

export function tierForCount(tiers: LevelTier[], count: number): LevelTier | null {
  const sorted = [...tiers].sort((a, b) => a.minHizbs - b.minHizbs || a.sortOrder - b.sortOrder);
  let picked: LevelTier | null = null;
  for (const tier of sorted) {
    if (tier.minHizbs <= count) picked = tier;
  }
  return picked;
}

export function validatedTier(tiers: LevelTier[], exams: LevelExam[], passMin: number): LevelTier | null {
  const passed = new Set(exams.filter((exam) => exam.gradeValue >= passMin).map((exam) => exam.tierId));
  return (
    [...tiers]
      .filter((tier) => passed.has(tier.id))
      .sort((a, b) => b.minHizbs - a.minHizbs || b.sortOrder - a.sortOrder)[0] ?? null
  );
}

/** Eligible when the reached tier has no successful exam at that tier or a higher one. */
export function isEligible(tiers: LevelTier[], count: number, exams: LevelExam[], passMin: number): boolean {
  const reached = tierForCount(tiers, count);
  if (!reached) return false;
  const passed = new Set(exams.filter((exam) => exam.gradeValue >= passMin).map((exam) => exam.tierId));
  return !tiers.some((tier) => passed.has(tier.id) && tier.minHizbs >= reached.minHizbs);
}

export function assessLevel(input: {
  history: LevelHistory[];
  exams: LevelExam[];
  tiers: LevelTier[];
  passMin: number;
  before?: string;
  /**
   * 1.5.4: the memorized-hizb count, when the caller has it (acquiredHizbCount: hizbs declared at enrolment
   * + validated new recitations in eighths or verses). Same figure as the learners list « Avancement ».
   */
  hizbs?: number;
}): LearnerLevel {
  const hizbs = input.hizbs ?? validatedHizbCount(input.history, input.before);
  const reached = tierForCount(input.tiers, hizbs);
  const validated = validatedTier(input.tiers, input.exams, input.passMin);
  return {
    hizbs,
    reached,
    validated,
    eligible: isEligible(input.tiers, hizbs, input.exams, input.passMin),
  };
}

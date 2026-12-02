type FeeLike = { id: string; labelFr: string; labelAr: string | null; amountMad: number };

/**
 * 1.4.3: the « standard » named fee of a centre, used to pre-fill a new learner:
 * the tier labelled Standard / عادي, else the 100 MAD tier, else none (amount falls back on 100).
 */
export function standardFee<T extends FeeLike>(fees: T[]): T | null {
  return (
    fees.find((fee) => fee.labelFr.trim().toLowerCase() === "standard" || (fee.labelAr ?? "").trim() === "عادي") ??
    fees.find((fee) => fee.amountMad === 100) ??
    null
  );
}

export const DEFAULT_MONTHLY_FEE = 100;

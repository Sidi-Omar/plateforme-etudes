/** One of the two names is enough. The missing one copies the other so the columns stay filled. */
export function pairNames(latin: string, arabic: string): { fullName: string; fullNameAr: string } | null {
  const fullName = latin.trim();
  const fullNameAr = arabic.trim();
  if (!fullName && !fullNameAr) return null;
  return { fullName: fullName || fullNameAr, fullNameAr: fullNameAr || fullName };
}

/** Empty or unreadable date becomes today. A real date is kept. */
export function dateOrToday(value: string, today: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today;
}

/** Empty or negative money becomes 0. */
export function feeOrZero(value: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return amount;
}

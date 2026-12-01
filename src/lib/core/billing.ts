export type YearMonth = { year: number; month: number };

export type PaySlice = {
  learnerId?: string | null;
  guardianId?: string | null;
  year: number;
  month: number;
  amountMad: number;
};

export type UnpaidLine = {
  scope: "individual" | "household";
  learnerId: string | null;
  guardianId: string | null;
  year: number;
  month: number;
  dueMad: number;
  paidMad: number;
  remainderMad: number;
};

export function toCents(mad: number): number {
  return Math.round((mad + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function monthOf(iso: string): YearMonth {
  const [year, month] = iso.slice(0, 10).split("-").map(Number);
  return { year, month };
}

export function monthIndex(month: YearMonth): number {
  return month.year * 12 + (month.month - 1);
}

export function eachMonth(start: YearMonth, end: YearMonth): YearMonth[] {
  const months: YearMonth[] = [];
  let year = start.year;
  let month = start.month;
  const last = monthIndex(end);
  while (monthIndex({ year, month }) <= last) {
    months.push({ year, month });
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

export function billingEnd(leftOn: string | null, asOf: string): YearMonth {
  if (!leftOn) return monthOf(asOf);
  const left = monthOf(leftOn);
  const end = monthOf(asOf);
  return monthIndex(left) < monthIndex(end) ? left : end;
}

export function learnerActiveInMonth(
  enrollmentDate: string,
  leftOn: string | null,
  month: YearMonth,
): boolean {
  const target = monthIndex(month);
  if (target < monthIndex(monthOf(enrollmentDate))) return false;
  if (!leftOn) return true;
  return target <= monthIndex(monthOf(leftOn));
}

function paidByMonth(slices: PaySlice[], matches: (slice: PaySlice) => boolean): Map<number, number> {
  const paid = new Map<number, number>();
  for (const slice of slices) {
    if (!matches(slice)) continue;
    const key = monthIndex({ year: slice.year, month: slice.month });
    paid.set(key, (paid.get(key) ?? 0) + toCents(slice.amountMad));
  }
  return paid;
}

export function unpaidIndividual(input: {
  learnerId: string;
  monthlyFeeMad: number;
  enrollmentDate: string;
  leftOn: string | null;
  asOf: string;
  payments: PaySlice[];
}): UnpaidLine[] {
  const fee = toCents(input.monthlyFeeMad);
  if (fee <= 0) return [];
  const start = monthOf(input.enrollmentDate);
  const end = billingEnd(input.leftOn, input.asOf);
  if (monthIndex(start) > monthIndex(end)) return [];
  const paid = paidByMonth(input.payments, (slice) => slice.learnerId === input.learnerId);
  const lines: UnpaidLine[] = [];
  for (const month of eachMonth(start, end)) {
    const got = paid.get(monthIndex(month)) ?? 0;
    if (got >= fee) continue;
    lines.push({
      scope: "individual",
      learnerId: input.learnerId,
      guardianId: null,
      year: month.year,
      month: month.month,
      dueMad: fromCents(fee),
      paidMad: fromCents(got),
      remainderMad: fromCents(fee - got),
    });
  }
  return lines;
}

export function unpaidHousehold(input: {
  guardianId: string;
  monthlyFeeMad: number;
  children: { enrollmentDate: string; leftOn: string | null }[];
  asOf: string;
  payments: PaySlice[];
}): UnpaidLine[] {
  const fee = toCents(input.monthlyFeeMad);
  if (fee <= 0 || input.children.length === 0) return [];
  const asOf = monthOf(input.asOf);
  let start: YearMonth | null = null;
  for (const child of input.children) {
    const enrolled = monthOf(child.enrollmentDate);
    if (!start || monthIndex(enrolled) < monthIndex(start)) start = enrolled;
  }
  if (!start || monthIndex(start) > monthIndex(asOf)) return [];
  const paid = paidByMonth(input.payments, (slice) => slice.guardianId === input.guardianId);
  const lines: UnpaidLine[] = [];
  for (const month of eachMonth(start, asOf)) {
    const active = input.children.some((child) =>
      learnerActiveInMonth(child.enrollmentDate, child.leftOn, month),
    );
    if (!active) continue;
    const got = paid.get(monthIndex(month)) ?? 0;
    if (got >= fee) continue;
    lines.push({
      scope: "household",
      learnerId: null,
      guardianId: input.guardianId,
      year: month.year,
      month: month.month,
      dueMad: fromCents(fee),
      paidMad: fromCents(got),
      remainderMad: fromCents(fee - got),
    });
  }
  return lines;
}

export function sumRemainders(lines: Pick<UnpaidLine, "remainderMad">[]): number {
  return fromCents(lines.reduce((sum, line) => sum + toCents(line.remainderMad), 0));
}

/** Fills the oldest selected months first. Rejects an amount above the selected remainder. */
export function allocateAmount(
  amountMad: number,
  lines: { year: number; month: number; remainderMad: number }[],
): { year: number; month: number; amountMad: number }[] {
  let left = toCents(amountMad);
  if (left <= 0) throw new Error("invalid_amount");
  const sorted = [...lines].sort((a, b) => monthIndex(a) - monthIndex(b));
  const allocations: { year: number; month: number; amountMad: number }[] = [];
  for (const line of sorted) {
    if (left <= 0) break;
    const room = toCents(line.remainderMad);
    if (room <= 0) continue;
    const take = Math.min(left, room);
    allocations.push({ year: line.year, month: line.month, amountMad: fromCents(take) });
    left -= take;
  }
  if (left > 0 || allocations.length === 0) throw new Error("amount_exceeds_due");
  return allocations;
}

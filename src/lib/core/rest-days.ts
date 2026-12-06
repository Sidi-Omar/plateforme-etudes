/**
 * 1.6.5: rest days declared by the centre, shown as periods. Consecutive dates with the same label make one period
 * (« Du 20/12 au 03/01 · Vacances »). Pure.
 */
export type RestDate = { id: string; onDate: string; label: string | null };

export type RestPeriod = { from: string; to: string; label: string | null; ids: string[]; days: number };

function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function restPeriods(dates: RestDate[]): RestPeriod[] {
  const sorted = [...dates].sort((a, b) => a.onDate.localeCompare(b.onDate));
  const periods: RestPeriod[] = [];
  for (const row of sorted) {
    const last = periods[periods.length - 1];
    if (last && nextDay(last.to) === row.onDate && (last.label ?? "") === (row.label ?? "")) {
      last.to = row.onDate;
      last.ids.push(row.id);
      last.days += 1;
    } else {
      periods.push({ from: row.onDate, to: row.onDate, label: row.label, ids: [row.id], days: 1 });
    }
  }
  return periods;
}

/** Every date from `from` to `to` included (at most `max` days); empty when the range is invalid. */
export function datesBetween(from: string, to: string, max = 366): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return [];
  const out: string[] = [];
  for (let day = from; day <= to && out.length < max; day = nextDay(day)) out.push(day);
  return out;
}

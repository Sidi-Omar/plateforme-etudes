export function asDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    const utcMidnight =
      value.getUTCHours() === 0 && value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0;
    const year = utcMidnight ? value.getUTCFullYear() : value.getFullYear();
    const month = String((utcMidnight ? value.getUTCMonth() : value.getMonth()) + 1).padStart(2, "0");
    const day = String(utcMidnight ? value.getUTCDate() : value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export function asTime(value: unknown): string {
  return String(value).slice(0, 5);
}

export function asNumber(value: unknown): number {
  return Number(value ?? 0);
}

export function asText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value);
  return text.length ? text : null;
}

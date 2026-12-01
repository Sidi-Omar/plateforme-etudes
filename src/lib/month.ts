/** First and last day of a "YYYY-MM" month. An invalid value gives month "" (caller falls back). */
export function monthBounds(month: string): { month: string; from: string; to: string } {
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : "";
  const [year, mon] = (valid || "1970-01").split("-").map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { month: valid, from: `${valid}-01`, to: `${valid}-${String(last).padStart(2, "0")}` };
}

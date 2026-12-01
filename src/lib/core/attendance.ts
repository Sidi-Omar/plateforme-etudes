export type AttendanceStatus = "present" | "absent" | "late" | "excused";

/**
 * Excused marks stay out of the denominator.
 * Late counts as attended: the learner was in the halaqa.
 */
export function attendanceRate(statuses: AttendanceStatus[]): number | null {
  const counted = statuses.filter((status) => status !== "excused");
  if (counted.length === 0) return null;
  const attended = counted.filter((status) => status === "present" || status === "late").length;
  return attended / counted.length;
}

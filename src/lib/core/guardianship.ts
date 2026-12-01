/** A learner needs a guardian when recorded as a child, or when the birth date is under 18. */
export function isUnder18(birthDate: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return false;
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = today.split("-").map(Number);
  let age = year - birthYear;
  if (month < birthMonth || (month === birthMonth && day < birthDay)) age -= 1;
  return age < 18;
}

export function needsGuardian(kind: "child" | "adult", birthDate: string, today: string): boolean {
  if (kind === "child") return true;
  return birthDate !== "" && isUnder18(birthDate, today);
}

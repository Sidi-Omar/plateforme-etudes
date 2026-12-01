export type MembershipState = "in" | "not_yet" | "left";

/** Whether a membership covers a session date. A later joined_on is not yet in the circle. */
export function membershipOn(joinedOn: string, leftOn: string | null, date: string): MembershipState {
  if (leftOn && leftOn <= date) return "left";
  if (joinedOn > date) return "not_yet";
  return "in";
}

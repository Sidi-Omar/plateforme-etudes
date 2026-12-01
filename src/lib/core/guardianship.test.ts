import { describe, expect, it } from "vitest";
import { isUnder18, needsGuardian } from "./guardianship";

describe("guardianship", () => {
  const today = "2026-10-20";

  it("treats the 18th birthday as adult", () => {
    expect(isUnder18("2008-10-20", today)).toBe(false);
    expect(isUnder18("2008-10-21", today)).toBe(true);
  });

  it("requires a guardian for a child and for a minor recorded as an adult", () => {
    expect(needsGuardian("child", "", today)).toBe(true);
    expect(needsGuardian("child", "1990-01-01", today)).toBe(true);
    expect(needsGuardian("adult", "2014-05-01", today)).toBe(true);
    expect(needsGuardian("adult", "1990-01-01", today)).toBe(false);
    expect(needsGuardian("adult", "", today)).toBe(false);
  });
});

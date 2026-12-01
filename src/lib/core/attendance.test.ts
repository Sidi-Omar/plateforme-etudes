import { describe, expect, it } from "vitest";
import { attendanceRate } from "./attendance";

describe("attendance rate", () => {
  it("counts late as attended and drops excused marks", () => {
    expect(attendanceRate(["present", "late", "absent", "excused"])).toBeCloseTo(2 / 3);
  });

  it("returns null when every mark is excused or the register is empty", () => {
    expect(attendanceRate([])).toBeNull();
    expect(attendanceRate(["excused", "excused"])).toBeNull();
  });
});

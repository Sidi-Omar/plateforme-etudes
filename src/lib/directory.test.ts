import { describe, expect, it } from "vitest";
import { dateOrToday, feeOrZero, pairNames } from "./directory";

describe("directory fields", () => {
  it("accepts a single name, arabic or latin", () => {
    expect(pairNames("", "ياسين")).toEqual({ fullName: "ياسين", fullNameAr: "ياسين" });
    expect(pairNames("Yassine", "")).toEqual({ fullName: "Yassine", fullNameAr: "Yassine" });
    expect(pairNames("  ", "  ")).toBeNull();
  });

  it("defaults a missing date to today and a missing fee to zero", () => {
    expect(dateOrToday("", "2026-11-15")).toBe("2026-11-15");
    expect(dateOrToday("2026-10-01", "2026-11-15")).toBe("2026-10-01");
    expect(feeOrZero("")).toBe(0);
    expect(feeOrZero("-5")).toBe(0);
    expect(feeOrZero("75")).toBe(75);
  });
});

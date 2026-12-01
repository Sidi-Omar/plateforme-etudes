import { describe, expect, it } from "vitest";
import { monthBounds } from "./month";

describe("monthBounds (dashboard 1.0.13b)", () => {
  it("covers the whole month, leap years included", () => {
    expect(monthBounds("2026-11")).toEqual({ month: "2026-11", from: "2026-11-01", to: "2026-11-30" });
    expect(monthBounds("2028-02").to).toBe("2028-02-29");
    expect(monthBounds("2026-12").to).toBe("2026-12-31");
  });

  it("rejects a malformed month", () => {
    expect(monthBounds("2026-13").month).toBe("");
    expect(monthBounds("x").month).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { membershipOn } from "./membership";

describe("membership on a session date", () => {
  it("includes a learner already in the circle and flags a later entry", () => {
    expect(membershipOn("2026-10-01", null, "2026-11-01")).toBe("in");
    expect(membershipOn("2026-11-08", null, "2026-11-01")).toBe("not_yet");
    expect(membershipOn("2026-10-01", "2026-11-01", "2026-11-01")).toBe("left");
    expect(membershipOn("2026-10-01", "2026-11-02", "2026-11-01")).toBe("in");
  });
});

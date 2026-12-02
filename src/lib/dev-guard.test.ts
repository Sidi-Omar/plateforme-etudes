import { describe, expect, it } from "vitest";
import { liveDbDevBlocked } from "./dev-guard";

describe("npm run dev live-db guard (1.4.0b)", () => {
  it("blocks a live DATABASE_URL without an explicit override", () => {
    expect(liveDbDevBlocked({ DATABASE_URL: "postgres://live" })).toBe(true);
    expect(liveDbDevBlocked({ DATABASE_URL: "postgres://live", DEMO_MODE: "false" })).toBe(true);
  });

  it("allows demo mode, an explicit override, or a missing DATABASE_URL", () => {
    expect(liveDbDevBlocked({ DATABASE_URL: "postgres://live", DEMO_MODE: "true" })).toBe(false);
    expect(liveDbDevBlocked({ DATABASE_URL: "postgres://live", ALLOW_LIVE_DB_DEV: "true" })).toBe(false);
    expect(liveDbDevBlocked({})).toBe(false);
    expect(liveDbDevBlocked({ DEMO_MODE: "true" })).toBe(false);
  });
});

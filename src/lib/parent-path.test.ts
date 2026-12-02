import { describe, expect, it } from "vitest";
import { hasInAppPrevious, parentHref, parentPath, recordAppPath, shouldUseHistoryBack } from "./parent-path";

describe("parent view", () => {
  it("steps up one level, and a tab returns to the page", () => {
    expect(parentPath("/learners")).toBe("/");
    expect(parentPath("/learners/abc")).toBe("/learners");
    expect(parentPath("/learners/abc/edit")).toBe("/learners/abc");
    expect(parentPath("/sessions/learner")).toBe("/sessions");
    expect(parentHref("/learners/abc", "progress")).toBe("/learners/abc");
    expect(parentHref("/center", "config")).toBe("/center");
    expect(parentHref("/learners/abc", null)).toBe("/learners");
  });
});

describe("back button (1.4.0b)", () => {
  it("does not go back when the tab has no in-app history (external link, empty referrer)", () => {
    expect(shouldUseHistoryBack({ referrer: "", origin: "https://app.example", inAppPrevious: false })).toBe(false);
    expect(shouldUseHistoryBack({ referrer: "https://wa.me/x", origin: "https://app.example", inAppPrevious: false })).toBe(false);
  });

  it("goes back after an in-app navigation, even if the first referrer was external", () => {
    expect(shouldUseHistoryBack({ referrer: "https://wa.me/x", origin: "https://app.example", inAppPrevious: true })).toBe(true);
    expect(shouldUseHistoryBack({ referrer: "https://app.example/learners", origin: "https://app.example", inAppPrevious: true })).toBe(true);
  });

  it("records a stack and trims when the same path is revisited", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (key: string) => mem.get(key) ?? null, setItem: (key: string, value: string) => mem.set(key, value) };
    expect(hasInAppPrevious(recordAppPath("/learners", store))).toBe(false);
    expect(hasInAppPrevious(recordAppPath("/learners/abc", store))).toBe(true);
    expect(recordAppPath("/learners", store)).toEqual(["/learners"]);
    expect(parentPath("/learners/abc")).toBe("/learners");
    expect(parentPath("/groups/xyz")).toBe("/groups");
  });
});

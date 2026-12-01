import { describe, expect, it } from "vitest";
import { parentHref, parentPath } from "./parent-path";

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

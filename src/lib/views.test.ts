import { describe, expect, it } from "vitest";
import { defaultBlocks, defaultColumnIds, resolveTab, sanitizeBlocks, sanitizeColumns, sanitizeDisplay, screensForRole } from "./views";

describe("view rights", () => {
  it("hides the fee column and the payments tab from a teacher", () => {
    expect(defaultColumnIds("learners", "teacher")).toEqual(["name", "group", "level"]);
    expect(sanitizeColumns("learners", "teacher", ["name", "fee", "absences"])).toEqual(["name", "absences"]);
    expect(sanitizeColumns("learners", "center_admin", ["name", "fee"])).toEqual(["name", "fee"]);
    expect(sanitizeColumns("payments", "teacher", ["receipt", "amount"])).toEqual([]);
    expect(resolveTab("learner", "teacher", undefined)).toBe("progress");
    expect(resolveTab("learner", "teacher", "payments")).toBe("progress");
    expect(resolveTab("learner", "center_admin", "payments")).toBe("payments");
    expect(resolveTab("learner", "center_admin", "stats")).toBe("stats");
    expect(resolveTab("group", "teacher", "settings")).toBe("settings");
  });

  it("drops the unpaid dashboard block for a teacher even if it was stored", () => {
    const blocks = sanitizeBlocks("teacher", [
      { id: "unpaid", visible: true },
      { id: "memos", visible: false },
      { id: "stats", visible: true },
    ]);
    expect(blocks.map((block) => block.id)).not.toContain("unpaid");
    expect(blocks.find((block) => block.id === "memos")?.visible).toBe(false);
    expect(blocks.find((block) => block.id === "alerts")?.visible).toBe(true);
    expect(blocks[0]?.id).toBe("memos");
    expect(blocks[1]?.id).toBe("stats");
  });

  it("keeps display settings inside the known sizes and densities", () => {
    expect(sanitizeDisplay("large", "compact")).toEqual({ textSize: "large", density: "compact", circle: 8 });
    expect(sanitizeDisplay("huge", "cozy", "16")).toEqual({ textSize: "normal", density: "comfortable", circle: 16 });
  });

  it("starts each role on a short list and a short dashboard", () => {
    expect(screensForRole("teacher")).toEqual(["learners", "groups", "sessions", "exams"]);
    expect(screensForRole("center_admin")).not.toContain("centers");
    expect(screensForRole("super_admin")).toContain("centers");
    expect(screensForRole("guardian")).toEqual([]);
    expect(defaultColumnIds("learners", "teacher")).toEqual(["name", "group", "level"]);
    expect(defaultColumnIds("learners", "center_admin")).toEqual(["name", "group", "level"]);
    expect(defaultColumnIds("sessions", "teacher")).toEqual(["date", "group", "status"]);
    expect(defaultColumnIds("sessions", "center_admin")).toEqual(["date", "group", "status", "teacher"]);
    expect(defaultColumnIds("groups", "teacher")).toEqual(["name"]);
    expect(defaultColumnIds("groups", "center_admin")).toContain("teacher");
    expect(sanitizeColumns("learners", "teacher", ["name", "teacher"])).toEqual(["name"]);
    const teacher = defaultBlocks("teacher").filter((block) => block.visible).map((block) => block.id);
    const direction = defaultBlocks("center_admin").filter((block) => block.visible).map((block) => block.id);
    expect(teacher).toEqual(["stats", "alerts", "today", "memos"]);
    expect(direction).toEqual(["stats", "unpaid", "alerts", "today"]);
    expect(sanitizeBlocks("teacher", null).filter((block) => block.visible).map((block) => block.id)).toEqual(teacher);
    expect(sanitizeBlocks("center_admin", null).find((block) => block.id === "levels")?.visible).toBe(false);
  });
});

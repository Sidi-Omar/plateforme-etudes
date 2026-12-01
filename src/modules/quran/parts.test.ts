import { describe, expect, it } from "vitest";
import { hizbBoard } from "./board";
import { togglePart } from "./circle";
import { portionFromParts, sixteenthSet } from "./evaluation";
import { sessionDateAllowed } from "@/lib/session-date";

describe("isolated parts", () => {
  it("selects only the clicked part, keeps holes, and deselects on a second click", () => {
    const eight = togglePart([], 4, 8);
    expect(eight).toEqual([4]);
    const both = togglePart(eight, 1, 8);
    expect(both).toEqual([1, 4]);
    expect(togglePart(both, 4, 8)).toEqual([1]);
    expect(togglePart([2], 0, 4)).toEqual([2]);
    expect(togglePart([1], 5, 4)).toEqual([1]);
  });

  it("counts exactly the chosen parts for a quarter, an eighth and a sixteenth", () => {
    const quarter = portionFromParts(4, 2, [1, 3]);
    const eighth = portionFromParts(8, 2, [4]);
    const sixteenth = portionFromParts(16, 2, [2, 5]);
    expect(quarter).toMatchObject({ start: 5, end: 7, parts: [5, 7] });
    expect(sixteenthSet(quarter!)).toEqual([17, 18, 19, 20, 25, 26, 27, 28]);
    expect(sixteenthSet(eighth!)).toEqual([23, 24]);
    expect(sixteenthSet(sixteenth!)).toEqual([18, 21]);
    const cells = hizbBoard(
      [
        { kind: "new", validates: true, portion: quarter! },
        { kind: "new", validates: true, portion: eighth! },
        { kind: "new", validates: true, portion: sixteenth! },
      ],
      16,
    );
    const covered = new Set([...sixteenthSet(quarter!), ...sixteenthSet(eighth!), ...sixteenthSet(sixteenth!)]);
    expect(covered.has(22)).toBe(false);
    expect(cells[1]).toMatchObject({ tone: "started", covered: covered.size });
    expect(cells[0].tone).toBe("empty");
    expect(cells[2].tone).toBe("empty");
  });

  it("does not let a filled range stand in for a hole", () => {
    const isolated = portionFromParts(8, 1, [4])!;
    const filled = { mode: "athman" as const, denominator: 8 as const, start: 1, end: 4 };
    expect(sixteenthSet(isolated)).toHaveLength(2);
    expect(sixteenthSet(filled)).toHaveLength(8);
  });
});

describe("session date", () => {
  it("allows today and the past, and refuses a future date", () => {
    expect(sessionDateAllowed("2026-11-10", "2026-11-10")).toBe(true);
    expect(sessionDateAllowed("2026-11-01", "2026-11-10")).toBe(true);
    expect(sessionDateAllowed("2026-11-11", "2026-11-10")).toBe(false);
    expect(sessionDateAllowed("tomorrow", "2026-11-10")).toBe(false);
  });
});

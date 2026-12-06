import { describe, expect, it } from "vitest";
import { hizbBoard } from "./board";
import { applyRevisionAlert, hizbCellBackground, priorCovering, priorHizbs, suggestedKind } from "./prior";

describe("prior acquired hizbs (Req-11.2)", () => {
  it("counts from 60 down by default, or from 1 up", () => {
    expect(priorHizbs(3, "desc")).toEqual([60, 59, 58]);
    expect(priorHizbs(3, "asc")).toEqual([1, 2, 3]);
    expect(priorHizbs(null)).toEqual([]);
    expect(priorHizbs(0)).toEqual([]);
  });

  it("covers the declared hizbs on the map without doubling evaluations", () => {
    const prior = priorCovering(2, "desc");
    const recited = [
      { kind: "new", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 473, end: 480 } },
    ];
    const cells = hizbBoard([...prior, ...recited], 8);
    expect(cells[59].tone).toBe("acquired");
    expect(cells[58].tone).toBe("acquired");
    expect(cells.filter((cell) => cell.tone === "acquired")).toHaveLength(2);
  });
});

describe("revision alert on the map (Req-11.1)", () => {
  it("marks an acquired hizb due when the last revision or recitation is older than the delay", () => {
    const cells = hizbBoard(
      [{ kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 8 } }],
      8,
    );
    const last = new Map<number, string>([[1, "2026-10-01"]]);
    const marked = applyRevisionAlert(cells, last, "2026-11-30", 30);
    expect(marked[0].tone).toBe("due");
    expect(applyRevisionAlert(cells, new Map([[1, "2026-11-20"]]), "2026-11-30", 30)[0].tone).toBe("acquired");
    expect(applyRevisionAlert(cells, new Map(), "2026-11-30", 30)[0].tone).toBe("due");
  });

  it("1.6.4: a hizb declared at enrolment and partly revised stays due, with the part revised", () => {
    const cells = hizbBoard(priorCovering(1, "desc"), 8);
    const half = [{ on: "2026-11-20", kind: "revision", portion: { mode: "athman" as const, denominator: 2 as const, start: 119, end: 119 } }];
    const last = new Map<number, string>([[60, "2026-11-20"]]);
    const partly = applyRevisionAlert(cells, last, "2026-11-30", 30, half)[59];
    expect(partly.tone).toBe("due");
    expect(partly.revised).toBe(8);
    expect(hizbCellBackground(partly)).toContain("linear-gradient");
    // The other half later, still within the delay: whole hizb revised → acquired.
    const whole = [...half, { on: "2026-11-25", kind: "revision", portion: { mode: "athman" as const, denominator: 2 as const, start: 120, end: 120 } }];
    expect(applyRevisionAlert(cells, last, "2026-11-30", 30, whole)[59].tone).toBe("acquired");
    // A revision older than the delay does not count.
    const old = [{ on: "2026-09-01", kind: "revision", portion: { mode: "athman" as const, denominator: 1 as const, start: 60, end: 60 } }];
    const stale = applyRevisionAlert(cells, last, "2026-11-30", 30, old)[59];
    expect(stale.tone).toBe("due");
    expect(stale.revised).toBeUndefined();
  });
});

describe("suggestion kind (Req-163.a)", () => {
  it("keeps new memorization until the 60 are covered, then only revisions", () => {
    expect(suggestedKind(0)).toBe("new");
    expect(suggestedKind(59)).toBe("new");
    expect(suggestedKind(60)).toBe("revision");
  });
});

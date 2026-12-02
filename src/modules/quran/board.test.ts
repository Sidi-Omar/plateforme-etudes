import { describe, expect, it } from "vitest";
import { currentHizb, fractionLabel, hizbBoard } from "./board";

const portion = (denominator: 4 | 8 | 16, start: number, end: number) => ({
  mode: "athman" as const,
  denominator,
  start,
  end,
});

describe("hizb map", () => {
  it("always paints sixty hizbs, empty until a validating new passage covers them", () => {
    const cells = hizbBoard([], 8);
    expect(cells).toHaveLength(60);
    expect(cells.every((cell) => cell.tone === "empty")).toBe(true);
    expect(fractionLabel(cells[0])).toBeNull();
  });

  it("colors an acquired hizb, a fraction in the current cut, and a thin remainder", () => {
    const cells = hizbBoard(
      [
        { kind: "new", validates: true, portion: portion(8, 1, 8) },
        { kind: "new", validates: true, portion: portion(4, 5, 5) },
        { kind: "new", validates: true, portion: portion(16, 33, 33) },
        { kind: "revision", validates: true, portion: portion(8, 25, 32) },
        { kind: "new", validates: false, portion: portion(8, 41, 48) },
      ],
      4,
    );
    expect(cells[0]).toMatchObject({ tone: "acquired", shownDone: 4, shownParts: 4 });
    expect(cells[1]).toMatchObject({ tone: "started", covered: 4, shownDone: 1, shownParts: 4 });
    expect(fractionLabel(cells[1])).toBe("1/4");
    expect(cells[2]).toMatchObject({ tone: "started", covered: 1, shownDone: 1, shownParts: 16 });
    expect(fractionLabel(cells[2])).toBe("1/16");
    expect(cells[3].tone).toBe("empty");
    expect(cells[5].tone).toBe("empty");
  });

  it("does not rewrite a passage when the current cut changes", () => {
    const history = [{ kind: "new", validates: true, portion: portion(16, 1, 2) }];
    expect(hizbBoard(history, 4)[0]).toMatchObject({ tone: "started", shownDone: 2, shownParts: 16 });
    expect(hizbBoard(history, 8)[0]).toMatchObject({ tone: "started", shownDone: 1, shownParts: 8 });
    expect(history[0].portion.denominator).toBe(16);
  });
});

describe("currentHizb (Req-151.b)", () => {
  const acquired = (hizbs: number[]) =>
    hizbBoard(
      hizbs.map((hizb) => ({
        kind: "new",
        validates: true,
        portion: portion(8, (hizb - 1) * 8 + 1, hizb * 8),
      })),
      8,
    );

  it("opens the next lower hizb after 60, 59, 58 in the usual 60→1 sense", () => {
    expect(currentHizb(acquired([60, 59, 58]), "desc")).toBe(57);
  });

  it("stays between 1 and 60 when the 60 are acquired", () => {
    const all = acquired(Array.from({ length: 60 }, (_, index) => index + 1));
    expect(currentHizb(all, "desc")).toBe(1);
    expect(currentHizb(all, "asc")).toBe(60);
  });

  it("keeps the 1→60 sense after the first hizbs", () => {
    expect(currentHizb(acquired([1, 2, 3]), "asc")).toBe(4);
  });
});


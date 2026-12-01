import { describe, expect, it } from "vitest";
import { circleForLearner, convertSpot, portionFromSpot, sliceTone, spotForHizb, spotFromPortion, tapSlice, type CircleSpot } from "./circle";
import { unitsFromLocal } from "./evaluation";

function spot(partial: CircleSpot): CircleSpot {
  return partial;
}

describe("circle to range", () => {
  it("keeps eight parts of one hizb", () => {
    const range = spot({ denominator: 8, hizb: 12, localStart: 3, localEnd: 5, endHizb: 12 });
    expect(portionFromSpot(range)).toEqual(unitsFromLocal(8, 12, 3, 5, 12));
    expect(sliceTone(range, 12, 2)).toBe("done");
    expect(sliceTone(range, 12, 3)).toBe("today");
    expect(sliceTone(range, 12, 5)).toBe("today");
    expect(sliceTone(range, 12, 6)).toBe("open");
  });

  it("keeps sixteen parts of one hizb", () => {
    const range = spot({ denominator: 16, hizb: 12, localStart: 5, localEnd: 10, endHizb: 12 });
    expect(portionFromSpot(range)).toEqual({ mode: "athman", denominator: 16, start: 181, end: 186 });
    expect(sliceTone(range, 12, 4)).toBe("done");
    expect(sliceTone(range, 12, 10)).toBe("today");
    expect(sliceTone(range, 12, 16)).toBe("open");
  });

  it("crosses into the next hizb on the circle of 8", () => {
    const start = spot({ denominator: 8, hizb: 12, localStart: 7, localEnd: 7, endHizb: 12 });
    const crossed = tapSlice(start, 13, 2);
    expect(crossed).toEqual({ denominator: 8, hizb: 12, localStart: 7, localEnd: 2, endHizb: 13 });
    expect(portionFromSpot(crossed)).toEqual({ mode: "athman", denominator: 8, start: 95, end: 98 });
    expect(sliceTone(crossed, 12, 8)).toBe("today");
    expect(sliceTone(crossed, 13, 2)).toBe("today");
    expect(sliceTone(crossed, 13, 3)).toBe("open");
    expect(sliceTone(crossed, 12, 6)).toBe("done");
  });

  it("crosses into the next hizb on the circle of 16", () => {
    const start = spot({ denominator: 16, hizb: 12, localStart: 14, localEnd: 14, endHizb: 12 });
    const crossed = tapSlice(start, 13, 3);
    expect(portionFromSpot(crossed)).toEqual({ mode: "athman", denominator: 16, start: 190, end: 195 });
    expect(sliceTone(crossed, 12, 16)).toBe("today");
    expect(sliceTone(crossed, 13, 1)).toBe("today");
    expect(sliceTone(crossed, 13, 4)).toBe("open");
  });

  it("extends to the touched part and shortens when that part is touched again", () => {
    const start = spot({ denominator: 8, hizb: 12, localStart: 3, localEnd: 3, endHizb: 12 });
    const extended = tapSlice(start, 12, 5);
    expect(extended.localEnd).toBe(5);
    const shortened = tapSlice(extended, 12, 5);
    expect(shortened.localEnd).toBe(4);
    expect(tapSlice(start, 12, 3)).toBe(start);
    expect(tapSlice(extended, 12, 1)).toBe(extended);
  });

  it("converts an aligned range between 8 and 16, including a hizb crossing", () => {
    const eighths = spot({ denominator: 8, hizb: 12, localStart: 7, localEnd: 2, endHizb: 13 });
    const sixteenths = convertSpot(eighths, 16);
    expect(portionFromSpot(sixteenths)).toEqual({ mode: "athman", denominator: 16, start: 189, end: 196 });
    expect(convertSpot(sixteenths, 8)).toEqual(eighths);
    const single = spotFromPortion(unitsFromLocal(16, 1, 1, 1));
    expect(convertSpot(single, 8)).toEqual({ denominator: 8, hizb: 1, localStart: 1, localEnd: 1, endHizb: 1 });
  });

  it("opens the learner's current cut, including a quarter, and keeps a passage's own cut", () => {
    expect(circleForLearner(16, null)).toBe(16);
    expect(circleForLearner(8, null)).toBe(8);
    expect(circleForLearner(4, null)).toBe(4);
    expect(circleForLearner(4, 16)).toBe(16);
  });

  it("opens the clicked hizb, and the suggested stop when it falls there", () => {
    const suggestion = { mode: "athman" as const, denominator: 8 as const, start: 3, end: 3 };
    expect(spotForHizb(1, 8, suggestion)).toEqual({ denominator: 8, hizb: 1, localStart: 3, localEnd: 3, endHizb: 1 });
    expect(spotForHizb(2, 4, suggestion)).toEqual({ denominator: 4, hizb: 2, localStart: 1, localEnd: 1, endHizb: 2 });
  });

  it("keeps four quarters of one hizb and converts them to eighths and sixteenths", () => {
    const quarter = spot({ denominator: 4, hizb: 3, localStart: 2, localEnd: 3, endHizb: 3 });
    expect(portionFromSpot(quarter)).toEqual({ mode: "athman", denominator: 4, start: 10, end: 11 });
    expect(sliceTone(quarter, 3, 1)).toBe("done");
    expect(sliceTone(quarter, 3, 2)).toBe("today");
    expect(sliceTone(quarter, 3, 4)).toBe("open");
    expect(convertSpot(quarter, 8)).toEqual({ denominator: 8, hizb: 3, localStart: 3, localEnd: 6, endHizb: 3 });
    expect(convertSpot(quarter, 16)).toEqual({ denominator: 16, hizb: 3, localStart: 5, localEnd: 12, endHizb: 3 });
    expect(convertSpot(convertSpot(quarter, 16), 4)).toEqual(quarter);
  });
});

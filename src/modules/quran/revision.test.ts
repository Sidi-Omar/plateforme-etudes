import { describe, expect, it } from "vitest";
import { portionFromParts } from "./evaluation";
import { formatRecitation } from "./format";
import { NEW_PORTIONS, REVISION_PORTIONS, lastRevisedOn, portionsFor, revisionDraft, revisionMap, revisionTone } from "./revision";

const whole = (hizb: number) => portionFromParts(1, hizb, [1])!;
const half = (hizb: number, part: number) => portionFromParts(2, hizb, [part])!;
const quarter = (hizb: number, part: number) => portionFromParts(4, hizb, [part])!;

describe("revision granularity", () => {
  it("offers only a quarter, a half and one hizb", () => {
    expect(REVISION_PORTIONS).toEqual([4, 2, 1]);
    expect(portionsFor("revision")).toEqual([4, 2, 1]);
    expect(portionsFor("revision")).not.toContain(16);
    expect(portionsFor("revision")).not.toContain(8);
    expect(portionsFor("revision")).not.toContain("verse");
  });

  it("leaves new memorization on 1/16, 1/8, 1/4 and verses", () => {
    expect(NEW_PORTIONS).toEqual([16, 8, 4, "verse"]);
    expect(portionsFor("new")).toEqual([16, 8, 4, "verse"]);
  });

  it("names a half and a whole hizb on their own line", () => {
    expect(formatRecitation(half(12, 2), "Bien")).toBe("Hizb 12 (قال رجلن من), 1/2 n°2, Bien");
    expect(formatRecitation(whole(12), "Bien")).toBe("Hizb 12 (قال رجلن من), Bien");
    expect(formatRecitation(half(12, 1), "Très bien", "ar")).toBe("الحزب 12 (قال رجلن من)، نصف 1، جيد جدا");
    expect(formatRecitation(whole(3), "Bien", "ar")).toBe("الحزب 3 (سيقول السفهاء من)، جيد");
  });
});

describe("revision map colors", () => {
  const on = "2026-11-23";

  it("paints an unlearned hizb gray even when a revision exists", () => {
    expect(revisionTone(false, null, on, 30)).toBe("unlearned");
    expect(revisionTone(false, on, on, 30)).toBe("unlearned");
  });

  it("paints a learned hizb dark orange when it was never revised", () => {
    expect(revisionTone(true, null, on, 30)).toBe("due");
  });

  it("paints green inside the delay, including the delay day itself", () => {
    expect(revisionTone(true, "2026-11-23", on, 30)).toBe("fresh");
    expect(revisionTone(true, "2026-10-24", on, 30)).toBe("fresh");
  });

  it("paints dark orange when the last revision is older than the delay", () => {
    expect(revisionTone(true, "2026-10-23", on, 30)).toBe("due");
    expect(revisionTone(true, "2026-11-01", on, 10)).toBe("due");
  });

  it("uses 30 days when the delay is missing", () => {
    expect(revisionTone(true, "2026-10-24", on, 0)).toBe("fresh");
    expect(revisionTone(true, "2026-10-23", on, 0)).toBe("due");
  });

  it("colors the sixty hizbs from what this learner has learned and revised", () => {
    const learned = Array.from({ length: 60 }, (_, index) => index === 0 || index === 11 || index === 49);
    const tones = revisionMap(
      learned,
      [
        { on: "2026-11-20", portion: whole(1) },
        { on: "2026-09-01", portion: half(12, 1) },
        { on: "2026-11-22", portion: quarter(3, 1) },
      ],
      on,
      30,
    );
    expect(tones).toHaveLength(60);
    expect(tones[0]).toBe("fresh");
    expect(tones[11]).toBe("due");
    expect(tones[2]).toBe("unlearned");
    expect(tones[49]).toBe("due");
    expect(tones.filter((tone) => tone === "unlearned")).toHaveLength(57);
  });

  it("keeps a revision of another hizb from refreshing this one", () => {
    const portion = whole(4);
    expect(lastRevisedOn(4, [{ on: "2026-11-01", portion }], on)).toBe("2026-11-01");
    expect(lastRevisedOn(5, [{ on: "2026-11-01", portion }], on)).toBeNull();
    expect(lastRevisedOn(4, [{ on: "2026-12-01", portion }], on)).toBeNull();
  });

  it("reads one saved quarter, half or hizb as its own draft", () => {
    expect(revisionDraft(quarter(50, 3), "g1", "note")).toMatchObject({
      hizb: 50,
      part: 3,
      denominator: 4,
      gradeId: "g1",
      comment: "note",
    });
    expect(revisionDraft(half(2, 2), "g1", null)?.part).toBe(2);
    expect(revisionDraft(whole(7), "g1", "")?.denominator).toBe(1);
    expect(revisionDraft(portionFromParts(8, 1, [1])!, "g1", "")).toBeNull();
    expect(revisionDraft({ mode: "verse", hizb: 1, verseFrom: 1, verseTo: 2 }, "g1", "")).toBeNull();
  });
});

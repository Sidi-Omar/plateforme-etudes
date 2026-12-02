import { describe, expect, it } from "vitest";
import { formatHomeRevisionHizbs, formatHomeRevisionRange, groupHomeRevisions, isDuplicateHomeDeclaration } from "./home-revision";
import { formatHizbPosition } from "./format";

describe("Req-168.a home revision wording", () => {
  it("names a single complete hizb without listing the eight athman", () => {
    expect(formatHomeRevisionRange([1], "ar")).toBe("مراجعة منزلية : الحزب 1 (الحمد لله رب)");
    expect(formatHomeRevisionRange([1], "fr")).toBe("Révision maison : Hizb 1 (الحمد لله رب)");
    expect(formatHomeRevisionRange([1], "ar")).not.toContain("ثمن");
  });

  it("names a contiguous range as hizbs from–to", () => {
    expect(formatHomeRevisionRange([1, 2, 3, 4, 5], "ar")).toBe("مراجعة منزلية : الأحزاب 1 إلى 5");
    expect(formatHomeRevisionRange([1, 2, 3, 4, 5], "fr")).toBe("Révision maison : Hizbs 1 à 5");
  });
});

describe("Req-168.a grouping and anti-duplicate", () => {
  it("groups one declaration (same learner, date and created_at) into a single card", () => {
    const created = "2026-12-01T23:12:48.623Z";
    const rows = [5, 4, 3, 2, 1].map((hizb) => ({
      id: `e${hizb}`,
      learnerId: "zayd",
      on: "2026-12-01",
      createdAt: created,
      hizb,
      note: null,
      status: "pending",
    }));
    const later = {
      id: "x1",
      learnerId: "zayd",
      on: "2026-12-01",
      createdAt: "2026-12-01T23:18:25.062Z",
      hizb: 1,
      note: null,
      status: "pending",
    };
    const grouped = groupHomeRevisions([...rows, later]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].hizbs).toEqual([1, 2, 3, 4, 5]);
    expect(grouped[0].ids).toHaveLength(5);
    expect(grouped[1].hizbs).toEqual([1]);
  });

  it("flags an identical range sent again within 30 seconds", () => {
    const now = new Date("2026-12-01T23:12:51.000Z");
    const recent = [{ on: "2026-12-01", createdAt: "2026-12-01T23:12:48.623Z", hizbs: [1, 2, 3, 4, 5] }];
    expect(isDuplicateHomeDeclaration(recent, { on: "2026-12-01", from: 1, to: 5, now })).toBe(true);
    expect(isDuplicateHomeDeclaration(recent, { on: "2026-12-01", from: 1, to: 12, now })).toBe(false);
    const later = new Date("2026-12-01T23:13:30.000Z");
    expect(isDuplicateHomeDeclaration(recent, { on: "2026-12-01", from: 1, to: 5, now: later })).toBe(false);
  });
});

describe("أحزاب للمراجعة — مصرّح بها في البيت (1.4.0a)", () => {
  it("groups one home declaration into a single short card and never lists ثمن 1 و 2 و … و 8", () => {
    const created = "2026-12-01T23:18:25.062Z";
    const rows = Array.from({ length: 12 }, (_, index) => ({
      id: `e${index + 1}`,
      learnerId: "zayd",
      on: "2026-12-01",
      createdAt: created,
      hizb: index + 1,
      note: null,
      status: "pending",
    }));
    const cards = groupHomeRevisions(rows);
    expect(cards).toHaveLength(1);
    expect(cards[0].hizbs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const label = formatHomeRevisionHizbs(cards[0].hizbs, "ar");
    expect(label).toBe("الأحزاب 1 إلى 12");
    expect(label).not.toMatch(/ثمن/);
    expect(`${label} · مُصرَّح بها`).not.toMatch(/ثمن 1 و 2/);
    const verbose = formatHizbPosition(
      { mode: "athman", denominator: 8, start: 89, end: 96 },
      "ar",
    );
    expect(verbose).toMatch(/ثمن/);
  });

  it("names a single complete hizb without the eight athman", () => {
    const label = formatHomeRevisionHizbs([12], "ar");
    expect(label).toMatch(/^الحزب 12/);
    expect(label).not.toMatch(/ثمن/);
  });
});

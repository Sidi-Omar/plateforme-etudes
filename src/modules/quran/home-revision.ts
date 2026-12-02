import type { Locale } from "@/lib/i18n/types";
import { shortHizbNameAr } from "./hizb-names";

export type HomeRevisionRow = {
  id: string;
  learnerId: string;
  on: string;
  createdAt: string;
  hizb: number;
  note: string | null;
  status: string;
};

export type HomeRevisionBatch = {
  ids: string[];
  learnerId: string;
  on: string;
  createdAt: string;
  hizbs: number[];
  note: string | null;
  status: string;
};

function hizbWithName(hizb: number, locale: Locale): string {
  const name = shortHizbNameAr(hizb);
  if (locale === "ar") return name ? `الحزب ${hizb} (${name})` : `الحزب ${hizb}`;
  return name ? `Hizb ${hizb} (${name})` : `Hizb ${hizb}`;
}

function uniqueSorted(hizbs: number[]): number[] {
  return [...new Set(hizbs.filter((hizb) => Number.isInteger(hizb) && hizb >= 1 && hizb <= 60))].sort((a, b) => a - b);
}

function isContiguous(hizbs: number[]): boolean {
  return hizbs.length > 1 && hizbs.every((hizb, index) => index === 0 || hizb === hizbs[index - 1] + 1);
}

/** Short range only: « الحزب 1 (الحمد لله رب) » / « الأحزاب 1 إلى 12 ». Never lists the eight athman. */
export function formatHomeRevisionHizbs(hizbs: number[], locale: Locale): string {
  const list = uniqueSorted(hizbs);
  if (list.length === 0) return "";
  if (list.length === 1) return hizbWithName(list[0], locale);
  if (isContiguous(list)) {
    const from = list[0];
    const to = list[list.length - 1];
    return locale === "ar" ? `الأحزاب ${from} إلى ${to}` : `Hizbs ${from} à ${to}`;
  }
  const names = list.map((hizb) => String(hizb)).join(locale === "ar" ? " و" : ", ");
  return locale === "ar" ? `الأحزاب ${names}` : `Hizbs ${names}`;
}

/** « مراجعة منزلية : الحزب 1 (الحمد لله رب) » / « Révision maison : Hizbs 1 à 5 ». */
export function formatHomeRevisionRange(hizbs: number[], locale: Locale): string {
  const badge = locale === "ar" ? "مراجعة منزلية" : "Révision maison";
  const list = formatHomeRevisionHizbs(hizbs, locale);
  return list ? `${badge} : ${list}` : badge;
}

export function batchHomeStatus(statuses: string[]): "confirmed" | "pending" {
  return statuses.every((status) => status === "confirmed" || status === "corrected") ? "confirmed" : "pending";
}

/**
 * One card per declaration. Rows of the same learner, date and created_at
 * (the insert transaction of declare_home_revision) are grouped together.
 */
export function groupHomeRevisions<T extends HomeRevisionRow>(rows: T[]): (HomeRevisionBatch & { rows: T[] })[] {
  const groups = new Map<string, T[]>();
  const order: string[] = [];
  for (const row of rows) {
    const key = `${row.learnerId}|${row.on}|${row.createdAt}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(row);
  }
  return order.map((key) => {
    const items = groups.get(key)!;
    const first = items[0];
    return {
      ids: items.map((item) => item.id),
      learnerId: first.learnerId,
      on: first.on,
      createdAt: first.createdAt,
      hizbs: uniqueSorted(items.map((item) => item.hizb)),
      note: items.map((item) => item.note).find((note) => note && note.trim()) ?? first.note,
      status: batchHomeStatus(items.map((item) => item.status)),
      rows: items,
    };
  });
}

/** Identical range declared again within `windowSeconds` (default 30 s). */
export function isDuplicateHomeDeclaration(
  recent: { on: string; createdAt: string | Date; hizbs: number[] }[],
  next: { on: string; from: number; to: number; now?: Date },
  windowSeconds = 30,
): boolean {
  const now = next.now ?? new Date();
  const expected = uniqueSorted(Array.from({ length: next.to - next.from + 1 }, (_, index) => next.from + index));
  return recent.some((batch) => {
    if (batch.on !== next.on) return false;
    const created = batch.createdAt instanceof Date ? batch.createdAt : new Date(batch.createdAt);
    if (Number.isNaN(created.getTime())) return false;
    if (now.getTime() - created.getTime() > windowSeconds * 1000) return false;
    const got = uniqueSorted(batch.hizbs);
    return got.length === expected.length && got.every((hizb, index) => hizb === expected[index]);
  });
}

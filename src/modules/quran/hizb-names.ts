import warsh from "./warsh.json";

const eighths = warsh.eighths as { hizb: number; thumn: number; nameAr: string }[];

/** Harakat, Quranic annotation marks and tatweel, so a name can be shown in a short label. */
export function stripArabicMarks(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Traditional Warsh name that opens each hizb. Public text, not learner data. */
export function hizbNamesAr(): string[] {
  return Array.from({ length: 60 }, (_, index) => {
    const hizb = index + 1;
    return eighths.find((item) => item.hizb === hizb && item.thumn === 1)?.nameAr ?? "";
  });
}

/** First three words of the Warsh opening, without marks: « قال فما خطبكم ». */
export function shortHizbNameAr(hizb: number): string {
  const raw = eighths.find((item) => item.hizb === hizb && item.thumn === 1)?.nameAr ?? "";
  return stripArabicMarks(raw).split(" ").filter(Boolean).slice(0, 3).join(" ");
}

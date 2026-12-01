import warsh from "./warsh.json";

const eighths = warsh.eighths as { hizb: number; thumn: number; nameAr: string }[];

/** Traditional Warsh name that opens each hizb. Public text, not learner data. */
export function hizbNamesAr(): string[] {
  return Array.from({ length: 60 }, (_, index) => {
    const hizb = index + 1;
    return eighths.find((item) => item.hizb === hizb && item.thumn === 1)?.nameAr ?? "";
  });
}

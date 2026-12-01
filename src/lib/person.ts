import type { Profile } from "@/lib/types";

/** Two letters for the signed-in person's avatar (EX-07). */
export function personInitials(name: string): string {
  const words = name.trim().split(/[\s-]+/).filter(Boolean).slice(0, 2);
  const letters = words
    .map((word) => {
      const bare = word.startsWith("ال") && Array.from(word).length > 2 ? word.slice(2) : word;
      return Array.from(bare)[0] ?? "";
    })
    .join("\u200C");
  if (!letters.replace(/\u200C/g, "")) return "•";
  // Latin: upper case, no joiner. Arabic: zero-width non-joiner keeps the two letters apart.
  return /[A-Za-z]/.test(letters) ? letters.replace(/\u200C/g, "").toUpperCase() : letters;
}

/** Visual style of the account card, per role (EX-07.2). Palette #1F3A5F / #2A9D8F. */
export function roleStyle(role: Profile["role"]): { avatar: string; badge: string } {
  switch (role) {
    case "super_admin":
      return { avatar: "bg-[#1F3A5F] text-white ring-2 ring-[#D4AF37]", badge: "bg-[#1F3A5F] text-white" };
    case "center_admin":
      return { avatar: "bg-[#2A9D8F] text-white ring-2 ring-[#1F3A5F]/20", badge: "bg-[#2A9D8F] text-white" };
    case "teacher":
      return { avatar: "bg-[#E6F4F2] text-[#1F3A5F] ring-2 ring-[#2A9D8F]", badge: "bg-[#E6F4F2] text-[#1F6F66]" };
    default:
      return { avatar: "bg-[#F4F6F9] text-[#1F3A5F] ring-2 ring-[#D5DCE6]", badge: "bg-[#F4F6F9] text-[#5B6573]" };
  }
}

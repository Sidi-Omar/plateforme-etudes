import type { Profile } from "@/lib/types";

const SKIP = new Set(["بن", "ابن", "ben", "ibn"]);

/** Two letters for the signed-in person's avatar (EX-07). Particles بن / ابن / ben / ibn are skipped. */
export function personInitials(name: string): string {
  const words = name.trim().split(/[\s-]+/).filter(Boolean);
  const kept = words.filter((word) => !SKIP.has(word.toLowerCase()));
  const source = (kept.length > 0 ? kept : words).slice(0, 2);
  const letters = source
    .map((word) => {
      const bare = word.startsWith("ال") && Array.from(word).length > 2 ? word.slice(2) : word;
      return Array.from(bare)[0] ?? "";
    })
    .join("\u200C");
  if (!letters.replace(/\u200C/g, "")) return "•";
  // Latin: upper case, no joiner. Arabic: zero-width non-joiner keeps the two letters apart.
  return /[A-Za-z]/.test(letters) ? letters.replace(/\u200C/g, "").toUpperCase() : letters;
}

/** Visual style of the account card, per role (EX-07.2). Colours come from the active palette tokens. */
export function roleStyle(role: Profile["role"]): { avatar: string; badge: string } {
  switch (role) {
    case "super_admin":
      return { avatar: "bg-primary text-primary-foreground ring-2 ring-brand-accent", badge: "bg-primary text-primary-foreground" };
    case "center_admin":
      return { avatar: "bg-sidebar-active text-primary-foreground ring-2 ring-primary/20", badge: "bg-sidebar-active text-primary-foreground" };
    case "teacher":
      return { avatar: "bg-accent text-primary ring-2 ring-brand-accent", badge: "bg-accent text-accent-foreground" };
    default:
      return { avatar: "bg-muted text-primary ring-2 ring-border", badge: "bg-muted text-muted-foreground" };
  }
}

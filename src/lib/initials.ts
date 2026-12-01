const SKIP = new Set(["centre", "center", "le", "la", "de", "du", "des", "al", "el"]);

/** Two letters for a center with no logo. Latin words such as « Centre » are skipped. */
export function centerInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s-]+/)
    .map((word) => word.trim())
    .filter(Boolean);
  const kept = words.filter((word) => !SKIP.has(word.toLowerCase()));
  const source = (kept.length > 0 ? kept : words).slice(0, 2);
  const letters = source
    .map((word) => {
      const bare = word.startsWith("ال") && Array.from(word).length > 2 ? word.slice(2) : word;
      return Array.from(bare)[0] ?? "";
    })
    .join("");
  if (!letters) return "•";
  return /[A-Za-z]/.test(letters) ? letters.toUpperCase() : letters;
}

/** Req-07.1: up to two initials of a person (first and last word), « ال » skipped as for centers. */
export function personInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const letters = picked
    .map((word) => {
      const bare = word.startsWith("ال") && Array.from(word).length > 2 ? word.slice(2) : word;
      return Array.from(bare)[0] ?? "";
    })
    .join("");
  if (!letters) return "•";
  return /[A-Za-z]/.test(letters) ? letters.toUpperCase() : letters;
}

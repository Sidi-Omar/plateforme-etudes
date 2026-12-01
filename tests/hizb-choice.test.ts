import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 1.2.2b : régression de la 1.2.2 — sur l'écran de récitation, le prof ne pouvait plus choisir le hizb
// directement (seulement ‹ › ; en mode versets aucune liste). Le choix direct des 60 hizbs revient.
describe("choix direct du hizb sur l'écran de récitation", () => {
  const entry = readFileSync(resolve("src/components/hizb-entry.tsx"), "utf8");

  it("affiche le sélecteur de hizb pour toutes les découpes et pour les versets", () => {
    const picker = entry.indexOf("<HizbPicker");
    const branch = entry.indexOf("{fraction ? (\n        <>");
    expect(picker).toBeGreaterThan(-1);
    expect(branch).toBeGreaterThan(picker);
  });

  it("propose les 60 hizbs, chacun touchable", () => {
    expect(entry).toContain('data-testid="hizb-picker-grid"');
    expect(entry).toContain("Array.from({ length: 60 }");
    expect(entry).toContain("data-testid={`pick-hizb-${number}`}");
  });

  it("transmet la couleur de chaque hizb depuis la page", () => {
    const page = readFileSync(resolve("src/app/(app)/sessions/learner/page.tsx"), "utf8");
    expect(page).toContain("cells={cells.map(");
  });
});

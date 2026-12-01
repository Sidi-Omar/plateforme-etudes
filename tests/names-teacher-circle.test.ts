import { describe, expect, it } from "vitest";
import { displayName } from "@/lib/names";
import { defaultTeacherCircle, resolveTeacherCircle } from "@/lib/teacher-circle";
import { APP_VERSION } from "@/lib/version";

describe("1.2.1a displayName", () => {
  it("français : nom latin NULL => nom arabe (jamais « null »)", () => {
    expect(displayName({ fullName: null, fullNameAr: "محمد" }, "fr")).toBe("محمد");
    expect(displayName({ fullName: "", fullNameAr: "محمد" }, "fr")).toBe("محمد");
    expect(displayName({ fullName: "  ", fullNameAr: "محمد" }, "fr")).toBe("محمد");
    expect(displayName({ fullNameAr: "محمد" }, "fr")).toBe("محمد");
  });
  it("arabe : nom arabe vide => nom latin", () => {
    expect(displayName({ fullName: "Mohamed", fullNameAr: null }, "ar")).toBe("Mohamed");
    expect(displayName({ fullName: "Mohamed", fullNameAr: "" }, "ar")).toBe("Mohamed");
  });
  it("garde la langue demandée quand les deux existent", () => {
    expect(displayName({ fullName: "Mohamed", fullNameAr: "محمد" }, "fr")).toBe("Mohamed");
    expect(displayName({ fullName: "Mohamed", fullNameAr: "محمد" }, "ar")).toBe("محمد");
  });
  it("cercles (name / nameAr) et rien du tout", () => {
    expect(displayName({ name: null, nameAr: "حلقة" }, "fr")).toBe("حلقة");
    expect(displayName({ name: "Cercle", nameAr: null }, "ar")).toBe("Cercle");
    expect(displayName({ fullName: null, fullNameAr: null }, "fr")).toBe("");
  });
});

describe("1.2.1a cercle du prof à l'ajout", () => {
  it("cercle choisi => gardé", () => {
    expect(resolveTeacherCircle("g2", ["g1"])).toBe("g2");
  });
  it("aucun choix et un seul cercle actif => rattachement d'office", () => {
    expect(resolveTeacherCircle("", ["g1"])).toBe("g1");
    expect(resolveTeacherCircle(null, ["g1"])).toBe("g1");
  });
  it("aucun choix et plusieurs ou zéro cercles => rien d'imposé", () => {
    expect(resolveTeacherCircle("", ["g1", "g2"])).toBeNull();
    expect(resolveTeacherCircle("", [])).toBeNull();
  });
  it("formulaire : premier cercle présélectionné, sinon aucun", () => {
    expect(defaultTeacherCircle([{ id: "g1" }, { id: "g2" }])).toBe("g1");
    expect(defaultTeacherCircle([])).toBe("");
  });
});

describe("version", () => {
  it("affiche 1.2.4a", () => {
    expect(APP_VERSION).toBe("1.2.4a");
  });
});

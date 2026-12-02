import { describe, expect, it } from "vitest";
import { DEFAULT_MONTHLY_FEE, standardFee } from "@/lib/fee-default";
import { pairNames } from "@/lib/directory";
import { parseAcquiredDirection, parseAcquiredHizbs } from "@/modules/quran/prior";
import fr from "../messages/fr.json";
import ar from "../messages/ar.json";

const tier = (id: string, labelFr: string, amountMad: number, labelAr: string | null = null) => ({ id, labelFr, labelAr, amountMad });

describe("1.4.3 pop-up d'inscription unifiée", () => {
  it("tarif par défaut : palier Standard du centre, sinon 100 MAD, sinon repli 100", () => {
    expect(standardFee([tier("f", "Familial", 75), tier("s", "Standard", 120)])?.id).toBe("s");
    expect(standardFee([tier("f", "Familial", 75), tier("x", "Mensuel", 100)])?.id).toBe("x");
    expect(standardFee([tier("a", "Autre", 90, "عادي")])?.id).toBe("a");
    expect(standardFee([tier("f", "Familial", 75)])).toBeNull();
    expect(standardFee([])).toBeNull();
    expect(DEFAULT_MONTHLY_FEE).toBe(100);
  });

  it("nom en arabe seul accepté (repli sur full_name)", () => {
    expect(pairNames("", "أحمد")).toEqual({ fullName: "أحمد", fullNameAr: "أحمد" });
    expect(pairNames("", "")).toBeNull();
  });

  it("hizbs : case décochée = 0, sens من الناس (desc) par défaut, من الفاتحة = asc", () => {
    expect(parseAcquiredHizbs("0")).toBe(0);
    expect(parseAcquiredHizbs("12")).toBe(12);
    expect(parseAcquiredHizbs("61")).toBeNull();
    expect(parseAcquiredDirection("desc")).toBe("desc");
    expect(parseAcquiredDirection("asc")).toBe("asc");
  });

  it("textes présents en arabe et en français", () => {
    for (const dict of [fr, ar] as unknown as Record<string, Record<string, string>>[]) {
      for (const key of ["required", "extra"]) expect(dict.form[key]).toBeTruthy();
      for (const key of ["hasHizbs", "hizbCount", "memoDirection", "fromNas", "fromFatiha", "payment"]) expect(dict.learner[key]).toBeTruthy();
      for (const key of ["add", "requiredNote", "emailAccount"]) expect(dict.teacher[key]).toBeTruthy();
    }
  });
});

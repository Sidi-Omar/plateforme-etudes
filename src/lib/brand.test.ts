import { describe, expect, it } from "vitest";
import { brandDefaults, brandLabel, normalizeReceiptPrefix } from "./brand";

describe("platform brand", () => {
  it("uses the French and Arabic defaults", () => {
    const brand = brandDefaults();
    expect(brand.nameFr).toBe("Plateforme Études");
    expect(brand.nameAr).toBe("منصة الدراسات");
    expect(brand.receiptPrefix).toBe("ETUDES");
    expect(brandLabel(brand, "fr")).toBe("Plateforme Études");
    expect(brandLabel(brand, "ar")).toBe("منصة الدراسات");
  });

  it("accepts a short receipt prefix and rejects a brand sentence", () => {
    expect(normalizeReceiptPrefix(" etudes ")).toBe("ETUDES");
    expect(normalizeReceiptPrefix("Plateforme Études")).toBeNull();
    expect(normalizeReceiptPrefix("A")).toBeNull();
  });
});

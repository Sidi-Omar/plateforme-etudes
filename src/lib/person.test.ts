import { describe, expect, it } from "vitest";
import { personInitials, roleStyle } from "./person";

describe("account card (EX-07)", () => {
  it("takes two initials, latin upper-cased, arabic kept", () => {
    expect(personInitials("omar lhaj")).toBe("OL");
    expect(personInitials("فاطمة الزهراء")).toBe("ف\u200Cز");
    expect(personInitials("")).toBe("•");
  });
  it("skips بن / ابن / ben / ibn (Req-162.a)", () => {
    expect(personInitials("زيد بن شقرون")).toBe("ز\u200Cش");
    expect(personInitials("زيد ابن شقرون")).toBe("ز\u200Cش");
    expect(personInitials("Zaid ben Chakroun")).toBe("ZC");
    expect(personInitials("Zaid Ibn Chakroun")).toBe("ZC");
  });
  it("gives each staff role its own style", () => {
    const styles = new Set(["super_admin", "center_admin", "teacher"].map((role) => roleStyle(role as never).avatar));
    expect(styles.size).toBe(3);
  });
});

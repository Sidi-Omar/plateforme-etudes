import { describe, expect, it } from "vitest";
import { centerInitials } from "./initials";
import { LOGO_MAX_BYTES, prepareLogo, sanitizeSvg } from "./logo";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="#1F3A5F"/></svg>`;

describe("center initials", () => {
  it("skips Centre and keeps the first two words", () => {
    expect(centerInitials("Centre An-Nour")).toBe("AN");
    expect(centerInitials("مركز النور")).toBe("من");
  });
});

describe("logo files", () => {
  it("resizes a png and keeps a clean svg", async () => {
    const png = await prepareLogo(PNG);
    expect(png.ext).toBe("png");
    expect(png.mime).toBe("image/png");
    expect(png.body.subarray(0, 4).toString("hex")).toBe("89504e47");
    const svg = await prepareLogo(new TextEncoder().encode(SVG));
    expect(svg.ext).toBe("svg");
    expect(svg.body.toString("utf8")).toContain("<circle");
  });

  it("rejects a script, an unknown file, and a file over 1 Mo", async () => {
    const cleaned = sanitizeSvg(`${SVG.slice(0, -6)}<script>alert(1)</script></svg>`);
    expect(cleaned).toContain("<circle");
    expect(cleaned?.toLowerCase()).not.toContain("script");
    await expect(prepareLogo(new TextEncoder().encode("<svg><script>x</script></svg>"))).rejects.toThrow("logo_type");
    await expect(prepareLogo(new TextEncoder().encode("not an image"))).rejects.toThrow("logo_type");
    await expect(prepareLogo(new Uint8Array(LOGO_MAX_BYTES + 1))).rejects.toThrow("logo_size");
  });
});

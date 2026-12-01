import sharp from "sharp";

export const LOGO_MAX_BYTES = 1_000_000;

export type PreparedLogo = {
  body: Buffer;
  ext: "png" | "svg";
  mime: "image/png" | "image/svg+xml";
};

export function sniffImage(bytes: Uint8Array): "png" | "jpeg" | "webp" | "svg" | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  const head = new TextDecoder().decode(bytes.slice(0, 256)).replace(/^\uFEFF/, "").trimStart().toLowerCase();
  if (head.startsWith("<svg") || head.startsWith("<?xml")) return "svg";
  return null;
}

/** Keep a drawing. Drop scripts, embedded documents, and event handlers. */
export function sanitizeSvg(source: string): string | null {
  let text = source.replace(/^\uFEFF/, "").trim();
  if (/<!doctype|<!entity/i.test(text)) return null;
  text = text.replace(/<\?xml[^?]*\?>/gi, "").trim();
  if (!/^<svg[\s>]/i.test(text) || !/<\/svg>\s*$/i.test(text)) return null;
  text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
  text = text.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  text = text.replace(/<iframe[\s\S]*?<\/iframe>/gi, "");
  text = text.replace(/<embed\b[^>]*\/?>/gi, "");
  text = text.replace(/<object[\s\S]*?<\/object>/gi, "");
  text = text.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  text = text.replace(/\s(?:href|xlink:href)\s*=\s*("|\')\s*javascript:[^"']*\1/gi, "");
  if (/<script|foreignobject|<iframe|<embed|<object|javascript:|\son[a-z]+\s*=/i.test(text)) return null;
  if (!/<(path|circle|rect|polygon|polyline|ellipse|line|text|g|use|image)\b/i.test(text)) return null;
  if (text.length === 0 || text.length > LOGO_MAX_BYTES) return null;
  return text;
}

export async function prepareLogo(bytes: Uint8Array): Promise<PreparedLogo> {
  if (bytes.byteLength === 0 || bytes.byteLength > LOGO_MAX_BYTES) throw new Error("logo_size");
  const kind = sniffImage(bytes);
  if (!kind) throw new Error("logo_type");
  if (kind === "svg") {
    const clean = sanitizeSvg(new TextDecoder().decode(bytes));
    if (!clean) throw new Error("logo_type");
    return { body: Buffer.from(clean, "utf8"), ext: "svg", mime: "image/svg+xml" };
  }
  const body = await sharp(Buffer.from(bytes))
    .rotate()
    .resize(256, 256, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return { body, ext: "png", mime: "image/png" };
}

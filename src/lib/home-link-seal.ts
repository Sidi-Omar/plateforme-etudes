import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * 1.5.6: seals the personal home-revision link token so the learner's file can show it again.
 * AES-256-GCM; the key comes from the server environment, never from the database.
 */
function key(): Buffer {
  const secret =
    process.env.HOME_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.DEMO_AUTH_SECRET || "platform-demo-dev-secret";
  return createHash("sha256").update(`home-link:${secret}`).digest();
}

export function sealHomeToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}

/** The token, or null when the value is missing, tampered with, or sealed with another key. */
export function unsealHomeToken(sealed: unknown): string | null {
  if (typeof sealed !== "string") return null;
  const parts = sealed.split(".");
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, body] = parts.map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    const token = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    return /^[0-9a-f]{64}$/.test(token) ? token : null;
  } catch {
    return null;
  }
}

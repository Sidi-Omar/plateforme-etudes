import "server-only";

import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { withOwner } from "@/lib/db/client";
import { isDemoMode } from "@/lib/mode";
import { cachedPublic } from "./public-cache";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function logoFileName(ext: "png" | "svg"): "logo.png" | "logo.svg" {
  return ext === "svg" ? "logo.svg" : "logo.png";
}

export function logoExt(path: string | null | undefined): "png" | "svg" | null {
  if (path === "logo.png") return "png";
  if (path === "logo.svg") return "svg";
  return null;
}

function logosDir() {
  return resolve(process.cwd(), ".data/logos");
}

function filePath(establishmentId: string, ext: "png" | "svg") {
  if (!UUID.test(establishmentId)) throw new Error("forbidden");
  return resolve(logosDir(), `${establishmentId}.${ext}`);
}

export async function writeDemoLogo(establishmentId: string, body: Buffer, ext: "png" | "svg") {
  await mkdir(logosDir(), { recursive: true });
  const other = ext === "png" ? "svg" : "png";
  await unlink(filePath(establishmentId, other)).catch(() => undefined);
  await writeFile(filePath(establishmentId, ext), body);
}

export async function removeDemoLogo(establishmentId: string) {
  if (!UUID.test(establishmentId)) return;
  await unlink(filePath(establishmentId, "png")).catch(() => undefined);
  await unlink(filePath(establishmentId, "svg")).catch(() => undefined);
}

export async function readDemoLogo(establishmentId: string, ext: "png" | "svg"): Promise<Buffer | null> {
  if (!UUID.test(establishmentId)) return null;
  try {
    return await readFile(filePath(establishmentId, ext));
  } catch {
    return null;
  }
}

export type KnownCenter = {
  id: string;
  name: string;
  nameAr: string | null;
  src: string | null;
};

type ActiveCenterRow = { id: string; name: string; name_ar: string | null; logo_path: string | null };

/** Active centres, for pages without a signed-in user (1.6.9: kept a few minutes, see public-cache). */
export function activeCenters(): Promise<ActiveCenterRow[]> {
  return cachedPublic("active-centers", () =>
    withOwner(
      (db) => db.query<ActiveCenterRow>(`select id, name, name_ar, logo_path from establishments where active order by name`),
      { read: true },
    ),
  );
}

/** Login brand when the database holds exactly one active center. */
export async function knownCenterBrand(): Promise<KnownCenter | null> {
  try {
    const rows = await activeCenters();
    if (rows.length !== 1) return null;
    const row = rows[0];
    if (!row) return null;
    const ext = logoExt(row.logo_path);
    let src: string | null = null;
    if (ext && isDemoMode()) {
      const body = await readDemoLogo(String(row.id), ext);
      if (body) src = `data:${ext === "svg" ? "image/svg+xml" : "image/png"};base64,${body.toString("base64")}`;
    } else if (ext) {
      src = `/logo/${row.id}`;
    }
    return {
      id: String(row.id),
      name: String(row.name ?? ""),
      nameAr: row.name_ar == null ? null : String(row.name_ar),
      src,
    };
  } catch {
    return null;
  }
}

export { LOGO_VERSION_COOKIE, logoUrl } from "@/lib/logo-url";

import { getSession } from "@/lib/auth/session";
import { withOwner, withUser } from "@/lib/db/client";
import { sanitizeSvg } from "@/lib/logo";
import { isDemoMode } from "@/lib/mode";
import { downloadCenterLogo } from "@/server/center-storage";
import { logoExt, logoFileName, readDemoLogo } from "@/server/logo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

async function visibleLogo(establishmentId: string): Promise<"png" | "svg" | null> {
  const session = await getSession();
  if (session) {
    const rows = await withUser(session.userId, (db) =>
      db.query<{ logo_path: string | null }>(`select logo_path from establishments where id = $1`, [establishmentId]),
    );
    return logoExt(rows[0]?.logo_path);
  }
  const rows = await withOwner((db) =>
    db.query<{ id: string; logo_path: string | null }>(
      `select id, logo_path from establishments where active order by name`,
    ),
  );
  if (rows.length !== 1 || String(rows[0]?.id) !== establishmentId) return null;
  return logoExt(rows[0]?.logo_path);
}

export async function GET(_request: Request, context: { params: Promise<{ establishmentId: string }> }) {
  const { establishmentId } = await context.params;
  if (!UUID.test(establishmentId)) return new Response(null, { status: 404 });
  const ext = await visibleLogo(establishmentId);
  if (!ext) return new Response(null, { status: 404 });
  const mime = ext === "svg" ? "image/svg+xml" : "image/png";
  const headers = {
    "Content-Type": mime,
    "Cache-Control": "private, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
  };
  try {
    const bytes = isDemoMode()
      ? await readDemoLogo(establishmentId, ext)
      : await downloadCenterLogo(establishmentId, logoFileName(ext));
    if (!bytes) return new Response(null, { status: 404 });
    if (ext === "svg" && !sanitizeSvg(new TextDecoder().decode(bytes))) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(bytes), { headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

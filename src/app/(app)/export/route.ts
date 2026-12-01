import { exportCenter } from "@/server/export";
import { requireProfile } from "@/server/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await requireProfile();
  const requested = new URL(request.url).searchParams.get("center") ?? "";
  const establishmentId =
    ctx.profile.role === "super_admin" ? requested : ctx.profile.role === "center_admin" ? ctx.profile.establishmentId ?? "" : "";
  if (!establishmentId) return new Response(null, { status: 403 });
  try {
    const data = await exportCenter(ctx.session.userId, establishmentId);
    const name = `centre-${establishmentId.slice(0, 8)}.json`;
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 403 });
  }
}

import { withUser } from "@/lib/db/client";
import { canManage, requireProfile } from "@/server/queries";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 1.2.4a: payment type of one learner, chosen from the Paiements view (Synthèse financière).
 * The trigger learner_fee_from_tier copies the tier amount into the monthly fee.
 * A plain JSON route: the list then refreshes itself, and the open lists stay open.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ ok: false }, { status: 403 });
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) return Response.json({ ok: false }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; feeTierId?: unknown } | null;
  const id = typeof body?.id === "string" && UUID.test(body.id) ? body.id : "";
  const tier = typeof body?.feeTierId === "string" && UUID.test(body.feeTierId) ? body.feeTierId : "";
  if (!id || (body?.feeTierId && !tier)) return Response.json({ ok: false }, { status: 400 });
  try {
    const changed = await withUser(ctx.session.userId, async (db) => {
      if (tier) {
        const found = await db.query(
          `select 1 from fee_tiers t join learners l on l.establishment_id = t.establishment_id where t.id = $1 and l.id = $2`,
          [tier, id],
        );
        if (found.length === 0) return 0;
      }
      const rows = await db.query(`update learners set fee_tier_id = $2 where id = $1 returning id`, [id, tier || null]);
      return rows.length;
    });
    return Response.json({ ok: changed > 0 }, { status: changed > 0 ? 200 : 404, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
}

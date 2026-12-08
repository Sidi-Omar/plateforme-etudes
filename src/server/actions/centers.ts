"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { normalizeReceiptPrefix } from "@/lib/brand";
import { pairNames } from "@/lib/directory";
import { withOwner, withUser } from "@/lib/db/client";
import { prepareLogo } from "@/lib/logo";
import { isDemoMode } from "@/lib/mode";
import { createConfirmedLogin, deleteLogin, rememberPassword } from "../provision";
import { alignAllCenterBuckets, ensureCenterBucketOnHost, removeCenterLogoFiles, uploadCenterLogo } from "../center-storage";
import { LOGO_VERSION_COOKIE, logoFileName, removeDemoLogo, writeDemoLogo } from "../logo";
import { forgetPublicCache } from "../public-cache";
import { requireProfile } from "../queries";
import { fail, isNextRedirect, reasonOrFail, text } from "./_shared";

export async function saveEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") fail("/establishments", new Error("forbidden"));
  let userId = "";
  let createdId = "";
  try {
    const adminPassword = String(formData.get("admin_password") ?? "");
    userId = await createConfirmedLogin(text(formData, "admin_email"), adminPassword);
    await withUser(ctx.session.userId, async (db) => {
      const created = await db.query<{ id: string }>(
        `insert into establishments (name, name_ar, city) values ($1, $2, $3) returning id`,
        [text(formData, "name"), text(formData, "name_ar") || null, text(formData, "city") || null],
      );
      createdId = String(created[0].id);
      await db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
         values ($1, $2, 'center_admin', $3, $4, $5)`,
        [
          userId,
          created[0].id,
          text(formData, "admin_name"),
          text(formData, "admin_name_ar") || null,
          text(formData, "admin_phone") || null,
        ],
      );
    });
    await rememberPassword(userId, text(formData, "admin_email"), adminPassword).catch(() => undefined);
    if (!isDemoMode() && createdId) await ensureCenterBucketOnHost(createdId).catch(() => undefined);
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  forgetPublicCache();
  revalidatePath("/establishments");
  redirect("/establishments?created=1");
}

export async function saveRiwayah(formData: FormData) {
  const ctx = await requireProfile();
  const reading = text(formData, "riwayah") === "hafs" ? "hafs" : "warsh";
  const id = text(formData, "establishment_id") || ctx.profile.establishmentId || "";
  const next = text(formData, "next");
  const back = next.startsWith("/") && !next.startsWith("//") ? next : "/more";
  if (ctx.profile.role === "teacher" || !id) fail(back, new Error("forbidden"));
  if (ctx.profile.role === "center_admin" && id !== ctx.profile.establishmentId) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`update establishments set riwayah = $2 where id = $1`, [id, reading]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  forgetPublicCache();
  revalidatePath("/", "layout");
  redirect(back);
}

export async function alignCenterLogos() {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin" || isDemoMode()) fail("/settings", new Error("forbidden"));
  try {
    await alignAllCenterBuckets();
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/settings", error);
  }
  redirect("/settings?buckets=1");
}

export async function savePlatformSettings(formData: FormData) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") fail("/settings", new Error("forbidden"));
  const nameFr = text(formData, "name_fr");
  const nameAr = text(formData, "name_ar");
  const receiptPrefix = normalizeReceiptPrefix(text(formData, "receipt_prefix"));
  if (!nameFr || !nameAr || nameFr.length > 80 || nameAr.length > 80 || !receiptPrefix) {
    fail("/settings", new Error("invalid"));
  }
  try {
    const updated = await withUser(ctx.session.userId, (db) =>
      db.query(
        `update platform_settings
         set name_fr = $1, name_ar = $2, receipt_prefix = $3,
             controller_name = $4, cndp_number = $5, updated_at = now()
         where id
         returning id`,
        [nameFr, nameAr, receiptPrefix, text(formData, "controller_name") || null, text(formData, "cndp_number") || null],
      ),
    );
    if (!updated.length) throw new Error("forbidden");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/settings", error);
  }
  forgetPublicCache();
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

export async function updateEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  const names = pairNames(text(formData, "name"), text(formData, "name_ar"));
  if (!names) fail("/establishments", new Error("invalid"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update establishments
         set name = $2, name_ar = $3, city = $4, phone = $5, email = $6, motto = $7
         where id = $1`,
        [
          id,
          names.fullName,
          names.fullNameAr,
          text(formData, "city") || null,
          text(formData, "phone") || null,
          text(formData, "email") || null,
          text(formData, "motto") || null,
        ],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  forgetPublicCache();
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function archiveEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, "/establishments");
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update establishments
         set active = $2, archived_reason = case when $2 then null else $3 end
         where id = $1`,
        [id, active, reason],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  forgetPublicCache();
  revalidatePath("/establishments");
  redirect("/establishments");
}

/**
 * Super-admin deletes a centre in two steps, both confirmed by typing the centre name:
 * an active centre is archived (reversible, nothing is lost); an archived centre is deleted
 * for good with all its data (ON DELETE CASCADE), its staff and portal logins and its logo.
 */
export async function deleteEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ name: string; active: boolean }>(`select name, active from establishments where id = $1`, [id]),
    );
    if (!rows.length) throw new Error("forbidden");
    if (text(formData, "confirm_name") !== String(rows[0].name).trim()) throw new Error("confirm_name");
    if (rows[0].active) {
      await withUser(ctx.session.userId, (db) =>
        db.query(`update establishments set active = false, archived_reason = $2 where id = $1`, [id, "Suppression demandée"]),
      );
    } else {
      const logins = await withOwner((db) =>
        db.query<{ id: string }>(`select id from profiles where establishment_id = $1 and role <> 'super_admin'`, [id]),
      );
      // One statement: on failure nothing is deleted. Today the audit triggers write rows for the
      // centre being deleted, so Postgres refuses it; a later migration must let the audit skip it.
      await withOwner((db) => db.query(`delete from establishments where id = $1`, [id])).catch(() => {
        throw new Error("hard_delete_blocked");
      });
      for (const login of logins) await deleteLogin(String(login.id)).catch(() => undefined);
      if (isDemoMode()) await removeDemoLogo(id).catch(() => undefined);
      else await removeCenterLogoFiles(id).catch(() => undefined);
    }
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  forgetPublicCache();
  revalidatePath("/establishments");
  redirect("/establishments");
}

const CENTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function logoBack(role: string, id: string) {
  return role === "super_admin" ? `/establishments?center=${id}&tab=fiche` : "/center";
}

async function logoEditor(establishmentId: string) {
  const ctx = await requireProfile();
  if (!CENTER_ID.test(establishmentId)) fail(ctx.profile.role === "center_admin" ? "/center" : "/establishments", new Error("forbidden"));
  if (ctx.profile.role === "center_admin") {
    if (establishmentId !== ctx.profile.establishmentId) fail("/center", new Error("forbidden"));
    return { ctx, back: "/center" };
  }
  if (ctx.profile.role !== "super_admin") fail("/", new Error("forbidden"));
  return { ctx, back: logoBack(ctx.profile.role, establishmentId) };
}

async function writeLogoRow(userId: string, establishmentId: string, filename: "logo.png" | "logo.svg" | null) {
  const rows = await withUser(userId, async (db) => {
    if (isDemoMode()) {
      if (filename) {
        await db.query(
          `delete from storage.objects where bucket_id = $1 and name like 'logo.%' and name <> $2`,
          [establishmentId, filename],
        );
        await db.query(
          `insert into storage.objects (bucket_id, name, owner)
           values ($1, $2, $3::uuid)
           on conflict (bucket_id, name) do update set owner = excluded.owner, updated_at = now()`,
          [establishmentId, filename, userId],
        );
      } else {
        await db.query(`delete from storage.objects where bucket_id = $1 and name like 'logo.%'`, [establishmentId]);
      }
    }
    return db.query<{ id: string }>(`update establishments set logo_path = $2 where id = $1 returning id`, [
      establishmentId,
      filename,
    ]);
  });
  if (!rows[0]) throw new Error("forbidden");
}

async function bumpLogoVersion() {
  const jar = await cookies();
  jar.set(LOGO_VERSION_COOKIE, String(Date.now()), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function saveCenterLogo(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) fail(back, new Error("logo_type"));
  let prepared: Awaited<ReturnType<typeof prepareLogo>>;
  try {
    prepared = await prepareLogo(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  const filename = logoFileName(prepared.ext);
  try {
    if (isDemoMode()) {
      await writeDemoLogo(establishmentId, prepared.body, prepared.ext);
      await writeLogoRow(ctx.session.userId, establishmentId, filename);
    } else {
      await uploadCenterLogo(establishmentId, filename, prepared.body, prepared.mime);
      await writeLogoRow(ctx.session.userId, establishmentId, filename);
    }
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  await bumpLogoVersion();
  revalidatePath("/center");
  forgetPublicCache();
  revalidatePath("/establishments");
  revalidatePath("/");
  redirect(back);
}

/** Devise du centre : le directeur pour son centre, le super administrateur pour tout centre. Vide = rien affiché. */
export async function saveCenterMotto(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ id: string }>(`update establishments set motto = $2 where id = $1 returning id`, [
        establishmentId,
        text(formData, "motto") || null,
      ]),
    );
    if (!rows[0]) throw new Error("forbidden");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/center");
  forgetPublicCache();
  revalidatePath("/establishments");
  forgetPublicCache();
  revalidatePath("/", "layout");
  redirect(back);
}

export async function removeCenterLogo(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  try {
    if (isDemoMode()) await removeDemoLogo(establishmentId);
    else await removeCenterLogoFiles(establishmentId);
    await writeLogoRow(ctx.session.userId, establishmentId, null);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  await bumpLogoVersion();
  revalidatePath("/center");
  forgetPublicCache();
  revalidatePath("/establishments");
  revalidatePath("/");
  redirect(back);
}

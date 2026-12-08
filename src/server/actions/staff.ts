"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { pairNames } from "@/lib/directory";
import { withUser } from "@/lib/db/client";
import { isDemoMode } from "@/lib/mode";
import { createConfirmedLogin, deleteLogin, provisionLogin, rememberPassword, resetLoginPassword, updateLoginEmail } from "../provision";
import { canManage, requireProfile } from "../queries";
import { fail, isNextRedirect, reasonOrFail, text } from "./_shared";

export async function saveTeacher(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canManage(ctx.profile.role) || !establishmentId) fail("/teachers", new Error("forbidden"));
  const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
  if (!names) fail("/teachers", new Error("invalid"));
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const phone = text(formData, "phone") || null;
  const duty = text(formData, "duty") || null;
  const wantsLogin = email.includes("@") && (isDemoMode() ? password.length >= 1 : true);
  let userId = "";
  try {
    if (!wantsLogin) {
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `insert into center_staff (establishment_id, full_name, full_name_ar, phone, email, duty)
           values ($1, $2, $3, $4, $5, $6)`,
          [establishmentId, names.fullName, names.fullNameAr, phone, email.includes("@") ? email : null, duty],
        ),
      );
    } else {
      userId = await provisionLogin(email, password, 1);
      await withUser(ctx.session.userId, (db) =>
        db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone, duty)
         values ($1, $2, 'teacher', $3, $4, $5, $6)`,
          [userId, establishmentId, names.fullName, names.fullNameAr, phone, duty],
        ),
      );
    }
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/teachers", error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
}

export async function openPortalAccess(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}?tab=profil`;
  if (!canManage(ctx.profile.role) || !learnerId) fail(back, new Error("forbidden"));
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email.includes("@") || (isDemoMode() && password.length < 8)) fail(back, new Error("invalid"));
  let userId = "";
  try {
    const current = await withUser(ctx.session.userId, (db) =>
      db.query(
        `select l.kind::text as kind, l.establishment_id, l.profile_id as learner_profile,
                l.full_name, l.full_name_ar, l.phone,
                g.id as guardian_id, g.profile_id as guardian_profile,
                g.full_name as guardian_name, g.full_name_ar as guardian_name_ar, g.phone as guardian_phone
         from learners l
         left join guardians g on g.id = l.guardian_id
         where l.id = $1`,
        [learnerId],
      ),
    );
    const row = current[0];
    if (!row) throw new Error("invalid");
    const kind = String(row.kind);
    if (kind === "child") {
      if (!row.guardian_id) throw new Error("guardian_required");
      if (row.guardian_profile) throw new Error("already_open");
    } else if (kind !== "adult") {
      throw new Error("invalid");
    } else if (row.learner_profile) {
      throw new Error("already_open");
    }
    userId = await provisionLogin(email, password);
    const adult = kind === "adult";
    await withUser(ctx.session.userId, async (db) => {
      await db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
         values ($1, $2, $3::public.user_role, $4, $5, $6)`,
        [
          userId,
          row.establishment_id,
          adult ? "learner" : "guardian",
          adult ? row.full_name : row.guardian_name,
          (adult ? row.full_name_ar : row.guardian_name_ar) || null,
          (adult ? row.phone : row.guardian_phone) || null,
        ],
      );
      if (adult) {
        await db.query(`update learners set profile_id = $1 where id = $2`, [userId, learnerId]);
      } else {
        await db.query(`update guardians set profile_id = $1, email = $2 where id = $3`, [
          userId,
          email,
          row.guardian_id,
        ]);
      }
    });
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}?access=1`);
}

export async function setTeacherActive(formData: FormData) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) fail("/teachers", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = text(formData, "reason");
  if (!active && reason.length < 2) fail("/teachers", new Error("reason_required"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role = 'teacher'`,
        [text(formData, "id"), active, reason, ctx.session.userId],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/teachers", error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
}

export async function saveDirector(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = text(formData, "establishment_id");
  if (ctx.profile.role !== "super_admin" || !establishmentId) fail("/establishments", new Error("forbidden"));
  const existing = text(formData, "id");
  let userId = "";
  try {
    if (existing) {
      const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
      if (!names) throw new Error("invalid");
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `update profiles set full_name = $2, full_name_ar = $3, phone = $4
           where id = $1 and role = 'center_admin' and establishment_id = $5`,
          [existing, names.fullName, names.fullNameAr, text(formData, "phone") || null, establishmentId],
        ),
      );
      const email = text(formData, "email");
      if (email) await updateLoginEmail(existing, email);
    } else {
      const password = String(formData.get("password") ?? "");
      userId = await createConfirmedLogin(text(formData, "email"), password);
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
           values ($1, $2, 'center_admin', $3, $4, $5)`,
          [userId, establishmentId, text(formData, "full_name"), text(formData, "full_name_ar") || null, text(formData, "phone") || null],
        ),
      );
      await rememberPassword(userId, text(formData, "email"), password).catch(() => undefined);
    }
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function setDirectorActive(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  if (id === ctx.session.userId) fail("/establishments", new Error("self_deactivate"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, "/establishments");
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role = 'center_admin'
         returning id`,
        [id, active, reason, ctx.session.userId],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function updateTeacher(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/teachers/${id}`;
  if (!canManage(ctx.profile.role) || !id) fail("/teachers", new Error("forbidden"));
  const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
  if (!names) fail(back, new Error("invalid"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles set full_name = $2, full_name_ar = $3, phone = $4 where id = $1 and role = 'teacher' returning id`,
        [id, names.fullName, names.fullNameAr, text(formData, "phone") || null],
      );
      if (!updated.length) throw new Error("forbidden");
    });
    const email = text(formData, "email");
    if (email) await updateLoginEmail(id, email);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
}

export async function resetAccountPassword(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = text(formData, "next") || "/teachers";
  if (!canManage(ctx.profile.role) || !id) fail(back, new Error("forbidden"));
  const password = String(formData.get("password") ?? "");
  if (isDemoMode() && password.length < 1) fail(back, new Error("invalid"));
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ role: string }>(`select role::text as role from profiles where id = $1`, [id]),
    );
    const role = rows[0]?.role;
    const allowed =
      role === "teacher" ||
      role === "guardian" ||
      role === "learner" ||
      (role === "center_admin" && ctx.profile.role === "super_admin");
    if (!allowed) throw new Error("forbidden");
    await resetLoginPassword(id, password);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}password=1`);
}

export async function setPortalActive(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const profileId = text(formData, "profile_id");
  const back = `/learners/${learnerId}?tab=profil`;
  if (!canManage(ctx.profile.role) || !learnerId || !profileId) fail(back, new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role in ('guardian', 'learner')
         returning id`,
        [profileId, active, reason, ctx.session.userId],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}?access=1`);
}

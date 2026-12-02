"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signDemoCookie } from "@/lib/auth/demo-cookie";
import { DEMO_COOKIE, LOCALE_COOKIE } from "@/lib/cookies";
import { createSupabaseServer } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/passwords";
import { withOwner, withSuperuser, withUser } from "@/lib/db/client";
import { isDemoMode } from "@/lib/mode";
import { deleteLogin, inviteLogin, requestPasswordResetEmail } from "../provision";
import { fetchEstablishment, fetchProfile } from "../queries";
import { fail, isNextRedirect, text } from "./_shared";

export async function login(formData: FormData) {
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  try {
    if (isDemoMode()) {
      const rows = await withSuperuser((db) =>
        db.query<{ id: string; encrypted_password: string }>(
          `select id, encrypted_password from auth.users where lower(email) = $1`,
          [email],
        ),
      );
      const user = rows[0];
      if (!user || !verifyPassword(password, String(user.encrypted_password))) redirect("/login?error=credentials");
      const profile = await withUser(String(user.id), (db) => fetchProfile(db, String(user.id)));
      if (!profile?.active) redirect("/login?error=inactive");
      if (profile.establishmentId) {
        const center = await withUser(String(user.id), (db) => fetchEstablishment(db, profile.establishmentId as string));
        if (!center?.active) redirect("/login?error=inactive");
      }
      const jar = await cookies();
      jar.set(DEMO_COOKIE, await signDemoCookie(String(user.id)), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
      redirect("/");
    }
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) redirect("/login?error=credentials");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/login", error);
  }
  redirect("/");
}

export async function requestPasswordReset(formData: FormData) {
  if (isDemoMode()) redirect("/login");
  try {
    await requestPasswordResetEmail(text(formData, "email"));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
  }
  redirect("/login?sent=1");
}

export async function updateOwnPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8 || password !== String(formData.get("confirm") ?? "")) fail("/auth/password", new Error("invalid"));
  try {
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error("auth_failed");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/auth/password", error);
  }
  redirect("/");
}

export async function bootstrapSuperAdmin(formData: FormData) {
  if (isDemoMode()) redirect("/login");
  const email = text(formData, "email").toLowerCase();
  const name = text(formData, "full_name");
  if (!email.includes("@") || name.length < 2) fail("/setup", new Error("invalid"));
  const existing = await withOwner((db) => db.query(`select id from profiles where role = 'super_admin' limit 1`));
  if (existing.length) redirect("/login");
  let userId = "";
  try {
    userId = await inviteLogin(email);
    const inserted = await withOwner((db) =>
      db.query(
        `insert into profiles (id, role, full_name, full_name_ar)
         select $1::uuid, 'super_admin', $2, $3
         where not exists (select 1 from profiles where role = 'super_admin')
         returning id`,
        [userId, name, text(formData, "full_name_ar") || null],
      ),
    );
    if (!inserted.length) throw new Error("forbidden");
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/setup", error);
  }
  redirect("/login?sent=1");
}

export async function logout() {
  if (isDemoMode()) {
    const jar = await cookies();
    jar.delete(DEMO_COOKIE);
  } else {
    const supabase = await createSupabaseServer();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function setLocale(formData: FormData) {
  const locale = text(formData, "locale") === "fr" ? "fr" : "ar";
  const next = text(formData, "next");
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

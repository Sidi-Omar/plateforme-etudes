import { createClient } from "@supabase/supabase-js";
import { hashPassword } from "@/lib/auth/passwords";
import { withOwner, withSuperuser } from "@/lib/db/client";
import { isDemoMode, siteUrl } from "@/lib/mode";
import { dbError } from "./errors";

export async function provisionLogin(email: string, password: string, minLength = 8): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) throw new Error("invalid");
  if (!isDemoMode()) return inviteLogin(normalized);
  if (password.length < minLength) throw new Error("invalid");
  if (isDemoMode()) {
    const id = crypto.randomUUID();
    try {
      await withSuperuser((db) =>
        db.query(
          `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, $3, now())`,
          [id, normalized, hashPassword(password)],
        ),
      );
    } catch (error) {
      const code = dbError(error);
      throw new Error(code === "email_taken" ? "email_taken" : "invalid");
    }
    return id;
  }
  throw new Error("invalid");
}

/**
 * 1.1.0: director account created directly (no invitation e-mail): password chosen by the super
 * admin, e-mail confirmed at once (admin createUser, email_confirm true). Used where the Supabase
 * e-mail limit blocked center creation.
 */
export async function createConfirmedLogin(email: string, password: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) throw new Error("invalid");
  if (isDemoMode()) return provisionLogin(normalized, password);
  if (password.length < 8) throw new Error("invalid");
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({ email: normalized, password, email_confirm: true });
  if (error || !data.user) {
    const message = error?.message?.toLowerCase() ?? "";
    throw new Error(message.includes("already") || message.includes("registered") ? "email_taken" : "auth_failed");
  }
  return data.user.id;
}

/**
 * Clear copy of the password in private.mots_de_passe (owner's choice), so that public.comptes
 * shows it (trigger comptes_from_book). Call after the profile row exists.
 */
export async function rememberPassword(userId: string, email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  if (!password) return;
  const run = isDemoMode() ? withSuperuser : withOwner;
  await run((db) =>
    db.query(
      `insert into private.mots_de_passe (email, user_id, mot_de_passe, modifie_le)
       values ($1, $2, $3, now())
       on conflict (email) do update set user_id = excluded.user_id, mot_de_passe = excluded.mot_de_passe, modifie_le = now()`,
      [normalized, userId, password],
    ),
  );
}

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("missing_service_role");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function inviteLogin(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) throw new Error("invalid");
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized, {
    redirectTo: `${siteUrl()}/auth/confirm`,
  });
  if (error || !data.user) {
    const message = error?.message?.toLowerCase() ?? "";
    throw new Error(message.includes("already") || message.includes("registered") ? "email_taken" : "auth_failed");
  }
  return data.user.id;
}

export async function requestPasswordResetEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("missing_service_role");
  const anon = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  await anon.auth.resetPasswordForEmail(normalized, { redirectTo: `${siteUrl()}/auth/confirm` });
}

export async function sendPasswordReset(userId: string) {
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const email = data.user?.email;
  if (error || !email) throw new Error("auth_failed");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: sent } = await anon.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/auth/password`,
  });
  if (sent) throw new Error("auth_failed");
}

export async function resetLoginPassword(userId: string, password: string) {
  if (!isDemoMode()) {
    await sendPasswordReset(userId);
    return;
  }
  if (password.length < 1) throw new Error("invalid");
  if (isDemoMode()) {
    const rows = await withSuperuser((db) =>
      db.query(`update auth.users set encrypted_password = $2 where id = $1 returning id`, [userId, hashPassword(password)]),
    );
    if (!rows.length) throw new Error("invalid");
  }
}

export async function updateLoginEmail(userId: string, email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) throw new Error("invalid");
  if (isDemoMode()) {
    try {
      const rows = await withSuperuser((db) =>
        db.query(`update auth.users set email = $2 where id = $1 returning id`, [userId, normalized]),
      );
      if (!rows.length) throw new Error("invalid");
    } catch (error) {
      const code = dbError(error);
      throw new Error(code === "email_taken" ? "email_taken" : "invalid");
    }
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("missing_service_role");
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } = await admin.auth.admin.updateUserById(userId, { email: normalized });
  if (error) throw new Error(error.message.toLowerCase().includes("already") ? "email_taken" : "auth_failed");
}

export async function deleteLogin(userId: string) {
  if (isDemoMode()) {
    await withSuperuser((db) => db.query(`delete from auth.users where id = $1`, [userId]));
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  await admin.auth.admin.deleteUser(userId);
}

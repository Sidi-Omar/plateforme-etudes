import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

// 1.0.13c — owner password book: definir_mot_de_passe / creer_compte run only without JWT
// (Supabase SQL editor) or as service_role; refused for anon and signed-in users.
const ADMIN = "20000000-0000-4000-8000-000000000002";
const EST = "10000000-0000-4000-8000-000000000001";

let db: PGlite;

async function as(claims: Record<string, unknown> | null, sql: string, params: unknown[] = [], role?: string) {
  return db.transaction(async (tx) => {
    if (claims) {
      if (claims.sub) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [claims.sub]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    }
    if (role) await tx.query(`set local role ${role}`);
    return (await tx.query(sql, params)).rows as Record<string, unknown>[];
  });
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  // Hosted Supabase installs pgcrypto in schema "extensions".
  await db.exec(`create schema if not exists extensions; create extension if not exists pgcrypto schema extensions;`);
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  const users = ["01", "02", "03", "04"].map((n) => `20000000-0000-4000-8000-0000000000${n}`);
  await db.exec(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ` +
      users.map((u, i) => `('${u}', 'u${i}@demo.local', 'x', now())`).join(", "),
  );
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
}, 120000);

describe("owner password book", () => {
  it("sets a bcrypt password without JWT and records it in clear", async () => {
    await as(null, `select public.definir_mot_de_passe('U1@demo.local', 'Essai-123')`);
    const [user] = await as(null, `select encrypted_password from auth.users where email = 'u1@demo.local'`);
    expect(String(user.encrypted_password)).toMatch(/^\$2a\$10\$/);
    const [ok] = await as(null, `select extensions.crypt('Essai-123', encrypted_password) = encrypted_password as ok from auth.users where email = 'u1@demo.local'`);
    expect(ok).toEqual({ ok: true });
    const book = await as(null, `select email, mot_de_passe, user_id from private.mots_de_passe order by email`);
    expect(book).toEqual([{ email: "u1@demo.local", mot_de_passe: "Essai-123", user_id: ADMIN }]);
  });

  it("updates the book when the password changes", async () => {
    await as(null, `select public.definir_mot_de_passe('u1@demo.local', 'Autre-456')`);
    const book = await as(null, `select mot_de_passe from private.mots_de_passe where email = 'u1@demo.local'`);
    expect(book).toEqual([{ mot_de_passe: "Autre-456" }]);
  });

  it("raises a clear error for an unknown e-mail", async () => {
    await expect(as(null, `select public.definir_mot_de_passe('personne@demo.local', 'x')`)).rejects.toThrow(/Aucun compte Auth/);
  });

  it("works for service_role", async () => {
    await as({ role: "service_role" }, `select public.definir_mot_de_passe('u2@demo.local', 'Svc-789')`, [], "service_role");
    const book = await as(null, `select mot_de_passe from private.mots_de_passe where email = 'u2@demo.local'`);
    expect(book).toEqual([{ mot_de_passe: "Svc-789" }]);
  });

  it("creates a full account (login + profile) and records the password", async () => {
    const [row] = await as(null, `select public.creer_compte('Nouveau.Prof@demo.local', 'Prof-2026', 'Nouveau Prof', 'teacher', $1) as id`, [EST]);
    const [profile] = await as(null, `select role, establishment_id, full_name from profiles where id = $1`, [row.id]);
    expect(profile).toEqual({ role: "teacher", establishment_id: EST, full_name: "Nouveau Prof" });
    const [ok] = await as(null, `select extensions.crypt('Prof-2026', encrypted_password) = encrypted_password as ok from auth.users where id = $1`, [row.id]);
    expect(ok).toEqual({ ok: true });
    const book = await as(null, `select mot_de_passe from private.mots_de_passe where email = 'nouveau.prof@demo.local'`);
    expect(book).toEqual([{ mot_de_passe: "Prof-2026" }]);
    await expect(as(null, `select public.creer_compte('nouveau.prof@demo.local', 'x', 'Doublon', 'teacher', $1)`, [EST])).rejects.toThrow(/existe déjà/);
  });

  it("refuses signed-in users and anon", async () => {
    const user = { sub: ADMIN, role: "authenticated" };
    await expect(as(user, `select public.definir_mot_de_passe('u1@demo.local', 'pirate')`, [], "authenticated")).rejects.toThrow(/permission denied/);
    await expect(as(user, `select public.creer_compte('x@demo.local', 'pirate', 'X', 'teacher', $1)`, [EST], "authenticated")).rejects.toThrow(/permission denied/);
    await expect(as(user, `select * from private.mots_de_passe`, [], "authenticated")).rejects.toThrow(/permission denied/);
    await expect(as({ role: "anon" }, `select public.definir_mot_de_passe('u1@demo.local', 'pirate')`, [], "anon")).rejects.toThrow(/permission denied/);
    await expect(as({ role: "anon" }, `select * from private.mots_de_passe`, [], "anon")).rejects.toThrow(/permission denied/);
  });

  it("refuses an owner session that carries a user JWT (inner check)", async () => {
    await expect(as({ sub: ADMIN, role: "authenticated" }, `select public.definir_mot_de_passe('u1@demo.local', 'pirate')`)).rejects.toThrow(/forbidden/);
    const book = await as(null, `select mot_de_passe from private.mots_de_passe where email = 'u1@demo.local'`);
    expect(book).toEqual([{ mot_de_passe: "Autre-456" }]);
  });
});

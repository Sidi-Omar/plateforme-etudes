import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { readdirSync, readFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { hashPassword } from "@/lib/auth/passwords";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoMode } from "@/lib/mode";

export type Db = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
};

function migrationFiles(): string[] {
  const dir = resolve(process.cwd(), "supabase/migrations");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => resolve(dir, name));
}

type DemoHandle = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  exec: (sql: string) => Promise<unknown>;
  transaction: <T>(fn: (tx: DemoHandle) => Promise<T>) => Promise<T>;
};

const globalStore = globalThis as typeof globalThis & {
  __platformDemo?: Promise<DemoHandle>;
  __platformSql?: {
    begin: <T>(fn: (tx: { unsafe: (sql: string, params?: unknown[]) => Promise<unknown> }) => Promise<T>) => Promise<T>;
    unsafe: (sql: string, params?: unknown[]) => Promise<unknown>;
  };
};

function readSql(path: string): string {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

async function openDemo(): Promise<DemoHandle> {
  const { PGlite } = await import("@electric-sql/pglite");
  mkdirSync(resolve(process.cwd(), ".data"), { recursive: true });
  const db = new PGlite(resolve(process.cwd(), ".data/pglite"));
  const existing = await db.query<{ name: string | null }>(
    `select to_regclass('public.schema_meta') as name`,
  );
  const fresh = !existing.rows[0]?.name;
  if (fresh) await db.exec(readSql("supabase/bootstrap-local.sql"));
  const applied = fresh
    ? new Set<string>()
    : new Set(
        (await db.query<{ version: string }>(`select version from public.schema_meta`)).rows.map((row) => row.version),
      );
  for (const file of migrationFiles()) {
    const version = basename(file).split("_")[0] ?? "";
    if (!applied.has(version)) await db.exec(readFileSync(file, "utf8"));
  }
  for (const account of DEMO_ACCOUNTS) {
    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at)
       values ($1, $2, $3, now())
       on conflict (id) do update set email = excluded.email, encrypted_password = excluded.encrypted_password`,
      [account.id, account.email, hashPassword(DEMO_PASSWORD)],
    );
  }
  if (fresh) await db.exec(readSql("supabase/seed-public.sql"));
  await db.exec(readSql("supabase/seed-pedagogy.sql"));
  return db as unknown as DemoHandle;
}

function demo(): Promise<DemoHandle> {
  if (!globalStore.__platformDemo) globalStore.__platformDemo = openDemo();
  return globalStore.__platformDemo;
}

function rowsOf(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (result && typeof result === "object" && "rows" in result) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

async function productionSql() {
  if (!globalStore.__platformSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("setup");
    const postgres = (await import("postgres")).default;
    const local = url.includes("localhost") || url.includes("127.0.0.1");
    globalStore.__platformSql = postgres(url, {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      ssl: local ? false : "require",
    }) as unknown as NonNullable<typeof globalStore.__platformSql>;
  }
  return globalStore.__platformSql;
}

/** Owner connection. Used only to read the public platform name when no user is signed in. */
export async function withOwner<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  if (isDemoMode()) {
    const db = await demo();
    return fn({
      query: async (sql, params) => rowsOf(await db.query(sql, params)) as never,
    });
  }
  const sql = await productionSql();
  return fn({
    query: async (statement, params) => rowsOf(await sql.unsafe(statement, params)) as never,
  });
}

async function applyUser(db: Db, userId: string) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  await db.query(`set local role authenticated`);
}

/**
 * 1.5.1: the demo database (PGlite) runs one transaction at a time. A read nested inside another one
 * (e.g. loadCircleStats calling listTeachers / listGrades inside its own read) waited forever for the
 * outer transaction, which waited for it: the whole demo server froze (page « Cercles » in production mode).
 * In demo mode a nested withUser for the same user now reuses the open transaction.
 * Production (Postgres) is unchanged: there a nested call keeps its own connection and transaction.
 */
const demoTx = new AsyncLocalStorage<{ userId: string; db: Db }>();

export async function withUser<T>(userId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (isDemoMode()) {
    const open = demoTx.getStore();
    if (open && open.userId === userId) return fn(open.db);
    const db = await demo();
    return db.transaction(async (tx) => {
      const queryable: Db = {
        query: async (sql, params) => rowsOf(await tx.query(sql, params)) as never,
      };
      await applyUser(queryable, userId);
      return demoTx.run({ userId, db: queryable }, () => fn(queryable));
    });
  }
  const sql = await productionSql();
  return sql.begin(async (tx) => {
    const queryable: Db = {
      query: async (statement, params) => rowsOf(await tx.unsafe(statement, params)) as never,
    };
    await applyUser(queryable, userId);
    return fn(queryable);
  });
}

export async function withSuperuser<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  if (!isDemoMode()) throw new Error("forbidden");
  const db = await demo();
  return fn({
    query: async (sql, params) => rowsOf(await db.query(sql, params)) as never,
  });
}

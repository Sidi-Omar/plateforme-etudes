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
    end: (options?: { timeout?: number }) => Promise<void>;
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

/**
 * 1.6.9: under load, some production requests waited more than 30 s (the load test showed up to 41 % at
 * 50 visitors) because a pooled connection could hang with no time limit, and every query queued behind it.
 * Now: 10 s to open a connection, 10 s per query (waiting for a free connection included), 8 s per statement
 * on the server inside transactions, connections recycled after 5 minutes. A query that exceeds its time
 * closes the whole pool, so the next request starts on fresh connections. Read-only public pages retry once;
 * writes never retry. Queries over 1 s are logged (first words of the SQL only, never the parameters).
 */
const CONNECT_TIMEOUT_S = 10;
const QUERY_TIMEOUT_MS = 10_000;
/** Whole transaction (a page may chain many queries); each query keeps its own 10 s limit. */
const TRANSACTION_TIMEOUT_MS = 30_000;
const STATEMENT_TIMEOUT = "8s";
const SLOW_QUERY_MS = 1_000;

export class DbTimeoutError extends Error {
  constructor() {
    super("db_timeout");
  }
}

const CONNECTION_ERRORS = new Set([
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
]);

function isConnectionError(error: unknown): boolean {
  if (error instanceof DbTimeoutError) return true;
  const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
  return CONNECTION_ERRORS.has(code);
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
      idle_timeout: 10,
      max_lifetime: 5 * 60,
      connect_timeout: CONNECT_TIMEOUT_S,
      ssl: local ? false : "require",
    }) as unknown as NonNullable<typeof globalStore.__platformSql>;
  }
  return globalStore.__platformSql;
}

/** Drops the current pool: queries still running get 2 s, then its connections are closed. */
function resetPool(pool: typeof globalStore.__platformSql) {
  if (!pool || globalStore.__platformSql !== pool) return;
  globalStore.__platformSql = undefined;
  pool.end({ timeout: 2 }).catch(() => undefined);
}

function sqlHead(statement: string) {
  return statement.replace(/\s+/g, " ").trim().slice(0, 80);
}

async function timed<T>(
  pool: typeof globalStore.__platformSql,
  statement: string,
  run: () => Promise<T>,
  limitMs = QUERY_TIMEOUT_MS,
): Promise<T> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DbTimeoutError()), limitMs);
  });
  try {
    return await Promise.race([run(), limit]);
  } catch (error) {
    if (isConnectionError(error)) {
      console.error(`[db] ${error instanceof DbTimeoutError ? "timeout" : "connection error"} after ${Date.now() - started} ms: ${sqlHead(statement)}`);
      resetPool(pool);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    const elapsed = Date.now() - started;
    if (elapsed > SLOW_QUERY_MS && elapsed < limitMs && limitMs === QUERY_TIMEOUT_MS) console.warn(`[db] slow ${elapsed} ms: ${sqlHead(statement)}`);
  }
}

/**
 * Owner connection, for the few reads made without a signed-in user (login page, parent link, logo) and
 * setup. Pass `{ read: true }` only when `fn` writes nothing: it is then run again once after a timeout
 * or a lost connection.
 */
export async function withOwner<T>(fn: (db: Db) => Promise<T>, options: { read?: boolean } = {}): Promise<T> {
  if (isDemoMode()) {
    const db = await demo();
    return fn({
      query: async (sql, params) => rowsOf(await db.query(sql, params)) as never,
    });
  }
  const attempt = async () => {
    const sql = await productionSql();
    return fn({
      query: async (statement, params) => rowsOf(await timed(sql, statement, () => sql.unsafe(statement, params))) as never,
    });
  };
  try {
    return await attempt();
  } catch (error) {
    if (!options.read || !isConnectionError(error)) throw error;
    return attempt();
  }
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
  // The pool may wait for a free connection before BEGIN: the whole transaction is bounded too.
  return timed(
    sql,
    "transaction",
    () =>
      sql.begin(async (tx) => {
        const queryable: Db = {
          query: async (statement, params) => rowsOf(await timed(sql, statement, () => tx.unsafe(statement, params))) as never,
        };
        await queryable.query(`set local statement_timeout = '${STATEMENT_TIMEOUT}'`);
        await applyUser(queryable, userId);
        return fn(queryable);
      }),
    TRANSACTION_TIMEOUT_MS,
  );
}

export async function withSuperuser<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  if (!isDemoMode()) throw new Error("forbidden");
  const db = await demo();
  return fn({
    query: async (sql, params) => rowsOf(await db.query(sql, params)) as never,
  });
}

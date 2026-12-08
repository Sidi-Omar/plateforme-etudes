import "server-only";

import { isDemoMode } from "@/lib/mode";

/**
 * 1.6.9: the login page and the parent link read the platform name and the centre name on every visit.
 * They change rarely: each server instance keeps them a few minutes, so a burst of visitors costs one read.
 * Only successful reads are kept (an error is never cached), concurrent misses share one read, and saving
 * a centre or the platform settings clears the cache of the instance that saved. The demo reads each time.
 */
const TTL_MS = 3 * 60_000;

type Entry = { at: number; value: unknown };

const store = globalThis as typeof globalThis & {
  __publicCache?: Map<string, Entry>;
  __publicInflight?: Map<string, Promise<unknown>>;
};

function entries() {
  if (!store.__publicCache) store.__publicCache = new Map();
  return store.__publicCache;
}

function inflight() {
  if (!store.__publicInflight) store.__publicInflight = new Map();
  return store.__publicInflight;
}

export async function cachedPublic<T>(key: string, load: () => Promise<T>, keep: (value: T) => boolean = () => true): Promise<T> {
  if (isDemoMode()) return load();
  const hit = entries().get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
  const pending = inflight().get(key);
  if (pending) return pending as Promise<T>;
  const run = load()
    .then((value) => {
      if (keep(value)) entries().set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => inflight().delete(key));
  inflight().set(key, run);
  return run;
}

export function forgetPublicCache() {
  store.__publicCache?.clear();
}

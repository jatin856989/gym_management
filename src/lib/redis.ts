import { Redis } from "ioredis";
import { env } from "./env";

const g = globalThis as unknown as { gymRedis?: Redis | null; gymMem?: Map<string, { v: string; exp: number }> };
const mem = (g.gymMem ??= new Map());

/** null means no REDIS_URL, which env.ts allows only outside production. */
function redis(): Redis | null {
  if (g.gymRedis === undefined) {
    const url = env().REDIS_URL;
    g.gymRedis = url ? new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 500, enableOfflineQueue: false }) : null;
    g.gymRedis?.on("error", (e) => console.error("redis error", e.message));
  }
  return g.gymRedis;
}

function memGet(key: string) {
  const hit = mem.get(key);
  if (hit && hit.exp > Date.now()) return hit;
  mem.delete(key);
  return undefined;
}

/** Read-through cache. If Redis is down, the value is loaded from the database. */
export async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  const r = redis();
  const hit = r ? await r.get(key).catch(() => null) : memGet(key)?.v;
  if (hit) return JSON.parse(hit) as T;
  const value = await load();
  const json = JSON.stringify(value);
  if (r) await r.set(key, json, "EX", ttlSec).catch(() => {});
  else mem.set(key, { v: json, exp: Date.now() + ttlSec * 1000 });
  return value;
}

export async function invalidate(...keys: string[]) {
  const r = redis();
  if (r) await r.del(...keys).catch(() => {});
  else keys.forEach((k) => mem.delete(k));
}

/** Fixed-window limit. Returns true when the request is allowed. */
export async function allow(key: string, limit: number, windowSec: number): Promise<boolean> {
  const r = redis();
  const k = `rl:${key}:${Math.floor(Date.now() / (windowSec * 1000))}`;
  if (r) {
    try {
      const res = await r.multi().incr(k).expire(k, windowSec).exec();
      return Number(res?.[0]?.[1] ?? 0) <= limit;
    } catch { /* fall back to a per-instance limit */ }
  }
  const n = Number(memGet(k)?.v ?? 0) + 1;
  mem.set(k, { v: String(n), exp: Date.now() + windowSec * 1000 });
  return n <= limit;
}

import pg from "pg";
import { env } from "./env";

pg.types.setTypeParser(1082, (v) => v); // date: keep YYYY-MM-DD, no timezone shift
pg.types.setTypeParser(20, (v) => { // bigint: paise and counts
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new RangeError("bigint out of safe range");
  return n;
});

const g = globalThis as unknown as { gymPools?: { app: pg.Pool; system: pg.Pool } };

function pools() {
  if (!g.gymPools) {
    const make = (connectionString: string) => {
      const pool = new pg.Pool({
        connectionString, max: env().DB_POOL_MAX,
        connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000, statement_timeout: 10_000,
      });
      pool.on("error", (err) => console.error("idle database connection failed", err.message));
      return pool;
    };
    g.gymPools = { app: make(env().DATABASE_URL), system: make(env().SYSTEM_DATABASE_URL) };
  }
  return g.gymPools;
}

export type Tx = pg.PoolClient;

async function transaction<T>(pool: pg.Pool, gymId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    // Transaction-local, so a pooled connection never carries a gym to the next request.
    if (gymId) await client.query("SELECT set_config('app.gym_id', $1, true)", [gymId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch((e: Error) => { broken = e; });
    throw err;
  } finally {
    client.release(broken);
  }
}

/** All gym data access goes through here. Row Level Security limits it to one gym. */
export const withGym = <T>(gymId: string, fn: (tx: Tx) => Promise<T>) => transaction(pools().app, gymId, fn);

/** Bypasses RLS. Only for login, the admin panel, webhooks and worker scans. */
export const withSystem = <T>(fn: (tx: Tx) => Promise<T>) => transaction(pools().system, null, fn);

export async function closePools() {
  if (!g.gymPools) return;
  await Promise.all([g.gymPools.app.end(), g.gymPools.system.end()]);
  g.gymPools = undefined;
}

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

/** Creates the two app roles, then applies new files from db/migrations in order. */
export async function migrate(ownerUrl: string, appPassword: string, systemPassword: string) {
  const db = new pg.Client({ connectionString: ownerUrl });
  await db.connect();
  try {
    await db.query("SELECT pg_advisory_lock(727001)"); // one migrator at a time
    for (const [role, password, extra] of [["gym_app", appPassword, "NOBYPASSRLS"], ["gym_system", systemPassword, "BYPASSRLS"]] as const) {
      const exists = await db.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role]);
      await db.query(`${exists.rowCount ? "ALTER" : "CREATE"} ROLE ${role} LOGIN ${extra} PASSWORD ${db.escapeLiteral(password)}`);
    }
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
    const dir = path.resolve("db/migrations");
    for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await db.query("BEGIN");
      try {
        await db.query(await readFile(path.join(dir, name), "utf8"));
        await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await db.query("COMMIT");
        console.log(`applied ${name}`);
      } catch (err) {
        await db.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    await db.end();
  }
}

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { closePools } from "../src/lib/db";
import { migrate } from "./migrate";
import { seed } from "./seed";
import { demoData, demoExtras } from "./demo-data";

// Local development database. Data is kept in .pgdata and settings in .env.local.
const PORT = 54329, hex = (n: number) => randomBytes(n).toString("hex");
if (!existsSync(".env.local")) {
  const [owner, app, system] = [hex(16), hex(16), hex(16)];
  const url = (u: string, p: string) => `postgres://${u}:${p}@127.0.0.1:${PORT}/gym`;
  writeFileSync(".env.local", [`APP_URL=http://localhost:3000`, `OWNER_DATABASE_URL=${url("postgres", owner)}`,
    `DATABASE_URL=${url("gym_app", app)}`, `SYSTEM_DATABASE_URL=${url("gym_system", system)}`, `ENCRYPTION_KEY=${hex(32)}`, ""].join("\n"));
}
process.loadEnvFile(".env.local");
const pass = (k: string) => new URL(process.env[k]!).password;
const dir = path.resolve(".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dir, user: "postgres", password: pass("OWNER_DATABASE_URL"), port: PORT, persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"], postgresFlags: ["-c", "listen_addresses=127.0.0.1"], onLog: () => {},
});
const fresh = !existsSync(path.join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
else readFileSync(path.join(dir, "PG_VERSION"));
await pg.start();
const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
try {
  if (fresh) await pg.createDatabase("gym");
  await migrate(process.env.OWNER_DATABASE_URL!, pass("DATABASE_URL"), pass("SYSTEM_DATABASE_URL"));
  await seed();
  await demoData();
  await demoExtras();
  await closePools();
  console.log(`database ready on port ${PORT}`);
} catch (err) { console.error(err); await pg.stop(); process.exit(1); }

import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { migrate } from "../scripts/migrate";

const freePort = () => new Promise<number>((resolve, reject) => {
  const s = createServer().once("error", reject).listen(0, "127.0.0.1", () => {
    const { port } = s.address() as { port: number };
    s.close(() => resolve(port));
  });
});

/** Starts a throwaway Postgres for the integration tests. */
export default async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "gym-test-pg-"));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir: path.join(dir, "data"), user: "postgres", password: "test", port, persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C", "--no-sync"],
    // Throwaway data, so skipping disk sync is safe here and much faster.
    postgresFlags: ["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off"], onLog: () => {},
  });
  await server.initialise();
  await server.start();
  const url = (user: string) => `postgres://${user}:test@127.0.0.1:${port}/gym`;
  const stop = async () => { await server.stop(); await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  try {
    await server.createDatabase("gym");
    await migrate(url("postgres"), "test", "test");
  } catch (err) { await stop(); throw err; }
  Object.assign(process.env, {
    APP_URL: "http://localhost:3000", DATABASE_URL: url("gym_app"), SYSTEM_DATABASE_URL: url("gym_system"),
    ENCRYPTION_KEY: "ab".repeat(32),
  });
  return stop;
}

import { existsSync } from "node:fs";
import { closePools } from "../src/lib/db";
import { deliver, schedule } from "../src/server/worker";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
let live = true; for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { live = false; });
let next = 0; console.log("worker started");
while (live) { let n = 0; try { if (Date.now() >= next) { await schedule(); next = Date.now() + 300_000; } n = await deliver(); } catch (e) { console.error("worker error", (e as Error).message); }
  if (n < 20) await new Promise((r) => setTimeout(r, 3000)); }
await closePools();

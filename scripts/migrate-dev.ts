import { migrate } from "./migrate";
import { demoData, demoExtras } from "./demo-data";
import { closePools } from "../src/lib/db";
import { appendFileSync, readFileSync } from "node:fs";
import * as webpush from "web-push";
if (!readFileSync(".env.local", "utf8").includes("VAPID_PUBLIC_KEY")) { const k = webpush.generateVAPIDKeys(); appendFileSync(".env.local", `VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}\nVAPID_SUBJECT=mailto:admin@example.com\n`); }
process.loadEnvFile(".env.local");
const pass = (k: string) => new URL(process.env[k]!).password;
await migrate(process.env.OWNER_DATABASE_URL!, pass("DATABASE_URL"), pass("SYSTEM_DATABASE_URL"));
await demoData();
await demoExtras();
await closePools();

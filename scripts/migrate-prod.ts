import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/crypto";
import { closePools, withSystem } from "../src/lib/db";
import { migrate } from "./migrate";
const pass = (k: string) => new URL(process.env[k]!).password;
await migrate(process.env.OWNER_DATABASE_URL!, pass("DATABASE_URL"), pass("SYSTEM_DATABASE_URL"));
const has = (await withSystem((t) => t.query("SELECT 1 FROM users WHERE role='admin' LIMIT 1"))).rowCount;
if (!has) { const pw = randomBytes(9).toString("base64url"), hash = await hashPassword(pw); await withSystem((t) => t.query("INSERT INTO users (role,name,login,password_hash,must_change_password) VALUES ('admin','Platform Admin','admin',$1,true)", [hash])); console.log(`FIRST ADMIN PASSWORD (must be changed at first login): ${pw}`); }
await closePools();

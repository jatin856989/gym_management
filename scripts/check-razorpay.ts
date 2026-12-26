// Creates a 1 rupee link in Razorpay test mode, cancels it, and saves the test keys (encrypted) to the local demo gym.
import { closePools, withGym, withSystem } from "../src/lib/db";
import { createPaymentLink, saveSecrets } from "../src/server/connections";
process.loadEnvFile(".env.local");
const k = { rzpKeyId: process.env.RZP_ID!, rzpSecret: process.env.RZP_SECRET! };
if (!k.rzpKeyId?.startsWith("rzp_test_")) throw new Error("test keys only");
const l = await createPaymentLink(k, { amount: 100, reference: `check-${Date.now()}`, description: "Connection check", name: "Test Member", phone: "9000000001" });
const r = await fetch(`https://api.razorpay.com/v1/payment_links/${l.id}/cancel`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${k.rzpKeyId}:${k.rzpSecret}`).toString("base64")}` } });
console.log("link created:", l.url.replace(/[^/]+$/, "..."), "| cancelled:", (await r.json()).status);
const gym = (await withSystem((t) => t.query("SELECT id FROM gyms WHERE slug='demo'"))).rows[0].id; await withGym(gym, (t) => saveSecrets(t, gym, k)); console.log("keys saved to the demo gym"); await closePools();

// Builds a real encrypted notification without sending it.
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
process.loadEnvFile(".env.local");
const e = createECDH("prime256v1"); e.generateKeys();
const d = await webpush.generateRequestDetails({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: e.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } }, "hello", { TTL: 60, timeout: 10_000, vapidDetails: { subject: process.env.VAPID_SUBJECT!, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! } });
console.log("push request ok:", d.method, d.headers["Content-Encoding"], String(d.headers.Authorization).slice(0, 8), "bytes", (d.body as Buffer).length);

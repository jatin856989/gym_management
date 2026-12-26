import { createHmac, timingSafeEqual } from "node:crypto";
import { decrypt, encrypt } from "../lib/crypto";
import type { Tx } from "../lib/db";
export type Secrets = { waToken?: string; waAppSecret?: string; rzpKeyId?: string; rzpSecret?: string; rzpWebhook?: string };
export async function secrets(tx: Tx, gymId: string): Promise<Secrets> { const e = (await tx.query("SELECT secrets_enc FROM gyms WHERE id=$1", [gymId])).rows[0]?.secrets_enc; return e ? JSON.parse(decrypt(e)) : {}; }
/** Empty fields keep the saved value, so keys never have to be shown again. */
export async function saveSecrets(tx: Tx, gymId: string, next: Secrets) {
  await tx.query("SELECT 1 FROM gyms WHERE id=$1 FOR UPDATE", [gymId]);
  const all = { ...(await secrets(tx, gymId)), ...Object.fromEntries(Object.entries(next).filter(([, v]) => v)) };
  await tx.query("UPDATE gyms SET secrets_enc=$2 WHERE id=$1", [gymId, encrypt(JSON.stringify(all))]); return all;
}
export function signed(body: string, secret: string | undefined, signature: string | null) {
  if (!secret || !signature) return false;
  const a = Buffer.from(createHmac("sha256", secret).update(body).digest("hex")), b = Buffer.from(signature.replace(/^sha256=/, ""));
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Stops calling a service for a minute after 5 failures in a row, so one outage can't tie up everything else. */
const circuits = new Map<string, { fails: number; until: number }>();
export async function call(service: string, url: string, init: RequestInit): Promise<Response> {
  const c = circuits.get(service) ?? { fails: 0, until: 0 };
  if (c.until > Date.now()) throw new Error(`${service} is paused after repeated failures`);
  try { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }); if (r.status >= 500) throw new Error(`${service} answered ${r.status}`); circuits.delete(service); return r; }
  catch (e) { c.fails++; if (c.fails >= 5) { c.until = Date.now() + 60_000; c.fails = 0; } circuits.set(service, c); throw e; }
}
const GRAPH = () => process.env.WHATSAPP_API_URL ?? "https://graph.facebook.com/v24.0", RZP = () => process.env.RAZORPAY_API_URL ?? "https://api.razorpay.com/v1";
export class Permanent extends Error {}
export async function sendWhatsApp(phoneId: string, token: string, to: string, message: object): Promise<string> {
  const r = await call("WhatsApp", `${GRAPH()}/${phoneId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to, ...message }) });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!r.ok) throw new (r.status === 429 ? Error : Permanent)(j.error?.message ?? `WhatsApp answered ${r.status}`);
  return j.messages![0]!.id;
}
export async function createPaymentLink(s: Secrets, p: { amount: number; reference: string; description: string; name: string; phone: string }) {
  const r = await call("Razorpay", `${RZP()}/payment_links`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${s.rzpKeyId}:${s.rzpSecret}`).toString("base64")}`, "Content-Type": "application/json" }, body: JSON.stringify({ amount: p.amount, currency: "INR", accept_partial: false, reference_id: p.reference, description: p.description, customer: { name: p.name, contact: `+91${p.phone}` }, notify: { sms: false, email: false } }) });
  const j = (await r.json().catch(() => ({}))) as { id?: string; short_url?: string; error?: { description?: string } };
  if (!r.ok || !j.id || !j.short_url) throw new Permanent(j.error?.description ?? "Razorpay could not create the link."); return { id: j.id, url: j.short_url };
}

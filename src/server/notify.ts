import type { Tx } from "../lib/db";
/** Every automatic message. `wa` is the text to submit to Meta for approval; {{n}} are filled from `params` in order. */
export const TEMPLATES = {
  gym_welcome: { title: "Welcome!", wa: "Hi {{1}}, welcome to {{2}}! We're glad you joined. Reply MENU any time for timings, fees and location.", params: ["name", "gym"], url: "/m" },
  gym_receipt: { title: "Payment received", wa: "Hi {{1}}, {{2}} received your payment of {{3}} for invoice {{4}}. Thank you!", params: ["name", "gym", "amount", "invoice"], url: "/m/me" },
  gym_renewal: { title: "Your plan is ending", wa: "Hi {{1}}, your {{2}} membership ends on {{3}}. Renew at the front desk to keep training without a break.", params: ["name", "gym", "date"], url: "/m/me" },
  gym_trial: { title: "Free trial", wa: "Hi {{1}}, your free trial at {{2}} is on {{3}}. Bring a water bottle and comfortable shoes. See you there!", params: ["name", "gym", "when"], url: "/" },
  gym_winback: { title: "We miss you", wa: "Hi {{1}}, we haven't seen you at {{2}} for a while. Come in this week and we'll help you restart gently.", params: ["name", "gym"], url: "/m/train" },
  gym_review: { title: "How are we doing?", wa: "Hi {{1}}, you've been training at {{2}} for a while now. Would you share a quick review? {{3}}", params: ["name", "gym", "link"], url: "/m" },
  gym_summary: { title: "Today at your gym", wa: "Hi {{1}}, today at {{2}}: {{3}} collected, {{4}} check-ins, {{5}} new enquiries.", params: ["name", "gym", "amount", "checkins", "leads"], url: "/today" },
  class_spot: { title: "You're in!", wa: "Hi {{1}}, a place opened up in {{3}} at {{2}}. You're now booked.", params: ["name", "gym", "class"], url: "/m/classes" },
} as const;
export type Template = keyof typeof TEMPLATES;
export const fill = (t: Template, p: Record<string, string>) => TEMPLATES[t].wa.replace(/\{\{(\d+)\}\}/g, (_, n) => p[TEMPLATES[t].params[Number(n) - 1]!] ?? "");

type To = { userId?: string | null; phone?: string | null; name: string };
/** Queues a message in the caller's transaction. WhatsApp needs automatic mode and the person's consent (a phone passed in). */
export async function notify(tx: Tx, gymId: string, to: To, template: Template, payload: Record<string, string>, key: string) {
  const gym = (await tx.query("SELECT name, whatsapp_mode FROM gyms WHERE id=$1", [gymId])).rows[0], data = JSON.stringify({ name: to.name.split(" ")[0], gym: gym.name, ...payload });
  const add = (channel: string, recipient: string) => tx.query("INSERT INTO messages (gym_id,channel,recipient,template,payload,dedupe_key) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (gym_id,dedupe_key) DO NOTHING", [gymId, channel, recipient, template, data, `${channel}:${key}`]);
  if (to.phone && gym.whatsapp_mode === "auto") await add("whatsapp", `91${to.phone}`);
  if (to.userId && (await tx.query("SELECT 1 FROM push_subscriptions WHERE gym_id=$1 AND user_id=$2 LIMIT 1", [gymId, to.userId])).rowCount) await add("push", to.userId);
}
export async function notifyMember(tx: Tx, gymId: string, memberId: string, t: Template, payload: Record<string, string>, key: string) {
  const m = (await tx.query("SELECT name, user_id, CASE WHEN whatsapp_opt_in THEN phone END AS phone FROM members WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL", [gymId, memberId])).rows[0];
  if (m) await notify(tx, gymId, { userId: m.user_id, phone: m.phone, name: m.name }, t, payload, key);
}
export async function sendReceipt(tx: Tx, gymId: string, payment: { id: string; invoice_id: string; amount_paise: number }) {
  const i = (await tx.query("SELECT number, member_id FROM invoices WHERE gym_id=$1 AND id=$2", [gymId, payment.invoice_id])).rows[0];
  await notifyMember(tx, gymId, i.member_id, "gym_receipt", { amount: `₹${(payment.amount_paise / 100).toLocaleString("en-IN")}`, invoice: i.number }, `receipt:${payment.id}`);
}

import { withGym, withSystem } from "../lib/db";
import { recordPayment } from "./billing";
import { secrets, sendWhatsApp, signed } from "./connections";
import { addLead } from "./leads";
import { sendReceipt } from "./notify";
import { bookTrial, openSlots } from "./trials";
/** Records a paid Razorpay link. Returns the HTTP status to answer with. */
export async function razorpayWebhook(gymId: string, body: string, signature: string | null): Promise<number> {
  return withGym(gymId, async (tx) => {
    if (!signed(body, (await secrets(tx, gymId)).rzpWebhook, signature)) return 401;
    const e = JSON.parse(body); if (e.event !== "payment_link.paid") return 200;
    const link = e.payload.payment_link.entity, pay = e.payload.payment.entity;
    const row = (await tx.query("SELECT invoice_id FROM payment_links WHERE razorpay_link_id=$1 FOR UPDATE", [link.id])).rows[0]; if (!row) return 200;
    const r = await recordPayment(tx, gymId, { invoiceId: row.invoice_id, method: "razorpay", amountPaise: pay.amount, idempotencyKey: `rzp:${pay.id}`, razorpayPaymentId: pay.id, reference: pay.id });
    await tx.query("UPDATE payment_links SET status='paid' WHERE razorpay_link_id=$1", [link.id]);
    if (!r.duplicate) await sendReceipt(tx, gymId, r.payment); return 200;
  });
}
type Inbound = { id: string; from: string; type: string; text?: { body: string }; interactive?: { list_reply?: { id: string }; button_reply?: { id: string } } };
const text = (body: string) => ({ type: "text", text: { body } });
const MENU = { type: "interactive", interactive: { type: "list", body: { text: "How can we help?" }, action: { button: "See options", sections: [{ title: "Options", rows: [{ id: "fees", title: "Fees" }, { id: "timings", title: "Timings" }, { id: "location", title: "Location" }, { id: "trial", title: "Book a free trial" }] }] } } };
export async function whatsappWebhook(body: string, signature: string | null): Promise<number> {
  let e; try { e = JSON.parse(body); } catch { return 400; }
  for (const change of (e.entry ?? []).flatMap((x: { changes?: unknown[] }) => x.changes ?? [])) {
    const v = change.value, phoneId = v?.metadata?.phone_number_id; if (!phoneId) continue;
    const gym = (await withSystem((tx) => tx.query("SELECT id, whatsapp_mode FROM gyms WHERE whatsapp_phone_id=$1 AND is_active", [phoneId]))).rows[0]; if (!gym) continue;
    const s = await withGym(gym.id, (tx) => secrets(tx, gym.id)); if (!signed(body, s.waAppSecret, signature)) return 401;
    // Updates can arrive out of order, so a message never moves back from read to sent.
    for (const st of v.statuses ?? []) await withGym(gym.id, (tx) => tx.query("UPDATE messages SET status=$2, error=$3 WHERE provider_id=$1 AND (CASE $2 WHEN 'sent' THEN status='sending' WHEN 'delivered' THEN status IN ('sending','sent') WHEN 'read' THEN status<>'failed' WHEN 'failed' THEN status NOT IN ('delivered','read') ELSE false END)", [st.id, st.status, st.errors?.[0]?.title ?? null]));
    if (gym.whatsapp_mode !== "auto" || !s.waToken) continue;
    for (const m of (v.messages ?? []) as Inbound[]) {
      if (!(await withSystem((tx) => tx.query("INSERT INTO webhook_events VALUES ('whatsapp',$1) ON CONFLICT DO NOTHING", [m.id]))).rowCount) continue;
      const name = (v.contacts?.[0]?.profile?.name as string | undefined)?.slice(0, 100) || "WhatsApp enquiry";
      try { await sendWhatsApp(phoneId, s.waToken, m.from, await reply(gym.id, m, name)); } catch (err) { console.error("whatsapp reply failed", (err as Error).message); }
    }
  }
  return 200;
}
async function reply(gymId: string, m: Inbound, name: string): Promise<object> {
  const id = m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id ?? m.text?.body.trim().toLowerCase() ?? "";
  return withGym(gymId, async (tx) => {
    const g = (await tx.query("SELECT * FROM gyms")).rows[0], phone = m.from.replace(/^91(?=\d{10}$)/, "");
    if (id === "stop") { await tx.query("UPDATE members SET whatsapp_opt_in=false WHERE phone=$1", [phone]); return text("Done. We won't send you automatic messages any more."); }
    if (/fee|price|plan/.test(id)) { const p = (await tx.query("SELECT name, price_paise FROM plans WHERE is_active ORDER BY duration_days")).rows; return text(p.length ? p.map((x) => `${x.name}: ₹${(x.price_paise / 100).toLocaleString("en-IN")}`).join("\n") : "Please call us for fees."); }
    if (/timing|open|time/.test(id)) return text(g.timings ?? "Please call us for timings.");
    if (/location|address|where/.test(id)) return text([g.address, g.maps_url].filter(Boolean).join("\n") || "Please call us for directions.");
    const known = /^[6-9]\d{9}$/.test(phone);
    if (id.startsWith("slot|") && known) { const [, slot, on] = id.split("|"), l = await addLead(tx, gymId, { name, phone, source: "whatsapp" }), s = (await openSlots(tx)).find((x) => x.id === slot && x.on === on); if (!s) return text("That time just filled up. Send TRIAL to see other times."); await bookTrial(tx, gymId, l.id, s.id, s.on); return text(`Your free trial is booked for ${s.label}. See you there!`); }
    if (/trial/.test(id)) { const slots = (await openSlots(tx)).slice(0, 10); return slots.length ? { type: "interactive", interactive: { type: "list", body: { text: "Pick a time for your free trial." }, action: { button: "See times", sections: [{ title: "Free times", rows: slots.map((s) => ({ id: `slot|${s.id}|${s.on}`, title: s.label.slice(0, 24) })) }] } } } : text("Please call us to plan your free trial."); }
    return MENU;
  });
}

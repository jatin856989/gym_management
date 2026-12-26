import { createHmac, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";
import { closePools, withGym, withSystem } from "../../src/lib/db";
import { sellPlan } from "../../src/server/billing";
import { createPaymentLink, saveSecrets } from "../../src/server/connections";
import { deliver, schedule } from "../../src/server/worker";
import { razorpayWebhook, whatsappWebhook } from "../../src/server/webhooks";
let gym: string, member: string, user: string, server: Server, fail = 0; const got: { url: string; auth?: string; body: any }[] = [];
const sign = (b: string, s: string) => createHmac("sha256", s).update(b).digest("hex");
const q = async (sql: string, v: unknown[] = []) => (await withGym(gym, (tx) => tx.query(sql, v))).rows;
beforeAll(async () => {
  // Stands in for Meta and Razorpay.
  server = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)).on("end", () => { if (fail > 0) { fail--; res.writeHead(503).end(); return; } got.push({ url: req.url!, auth: req.headers.authorization, body: JSON.parse(b) }); res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(req.url!.includes("payment_links") ? { id: "plink_1", short_url: "https://rzp.io/x" } : { messages: [{ id: `wamid.${randomUUID()}` }] })); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); const u = `http://127.0.0.1:${(server.address() as { port: number }).port}`; process.env.WHATSAPP_API_URL = u; process.env.RAZORPAY_API_URL = u;
  gym = (await withSystem((tx) => tx.query("INSERT INTO gyms (name,slug,state_code,checkin_secret,whatsapp_mode,whatsapp_phone_id,timings) VALUES ('Iron','msg-gym','27','s','auto','555','6 to 10') RETURNING id"))).rows[0].id;
  await withGym(gym, async (tx) => { await saveSecrets(tx, gym, { waToken: "tok", waAppSecret: "app", rzpKeyId: "k", rzpSecret: "s", rzpWebhook: "hook" });
    user = (await tx.query("INSERT INTO users (gym_id,role,name,login,password_hash) VALUES ($1,'member','Asha','asha','x') RETURNING id", [gym])).rows[0].id;
    member = (await tx.query("INSERT INTO members (gym_id,name,phone,referral_code,whatsapp_opt_in,user_id) VALUES ($1,'Asha Rao','9811111111','A',true,$2) RETURNING id", [gym, user])).rows[0].id;
    const quiet = (await tx.query("INSERT INTO members (gym_id,name,phone,referral_code) VALUES ($1,'No Consent','9822222222','B') RETURNING id", [gym])).rows[0].id, plan = (await tx.query("INSERT INTO plans (gym_id,name,duration_days,price_paise) VALUES ($1,'Week',8,100000) RETURNING id", [gym])).rows[0].id;
    for (const m of [member, quiet]) await sellPlan(tx, gym, { memberId: m, planId: plan }); });
});
afterAll(async () => { server.close(); await closePools(); });
const noon = () => { const d = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); return new Date(`${d}T12:00:00+05:30`); };
it("sends a renewal reminder once, only with consent, and retries an outage", async () => {
  await Promise.all([schedule(noon()), schedule(noon())]); await schedule(noon());
  expect(await q("SELECT recipient, template FROM messages")).toEqual([{ recipient: "919811111111", template: "gym_renewal" }]);
  fail = 1; await deliver(); expect((await q("SELECT status, attempts FROM messages"))[0]).toEqual({ status: "queued", attempts: 1 });
  expect(await deliver()).toBe(0);
  await q("UPDATE messages SET next_attempt_at=now()"); await Promise.all([deliver(), deliver()]);
  expect(got).toHaveLength(1); expect(got[0]).toMatchObject({ url: "/555/messages", auth: "Bearer tok", body: { to: "919811111111", template: { name: "gym_renewal" } } });
  expect(got[0]!.body.template.components[0].parameters.map((p: { text: string }) => p.text).slice(0, 2)).toEqual(["Asha", "Iron"]);
});
it("trusts only signed payment webhooks and records each payment once", async () => {
  const inv = (await q("SELECT id, total_paise FROM invoices WHERE member_id=$1", [member]))[0]!, l = await createPaymentLink({ rzpKeyId: "k", rzpSecret: "s" }, { amount: inv.total_paise, reference: "r", description: "d", name: "A", phone: "9811111111" });
  await q("INSERT INTO payment_links (gym_id,invoice_id,razorpay_link_id,short_url,amount_paise) VALUES ($1,$2,$3,$4,$5)", [gym, inv.id, l.id, l.url, inv.total_paise]);
  const body = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: l.id } }, payment: { entity: { id: "pay_1", amount: inv.total_paise } } } });
  expect(await razorpayWebhook(gym, body, sign(body, "wrong"))).toBe(401); expect(await razorpayWebhook(gym, body, null)).toBe(401); expect(await q("SELECT 1 FROM payments")).toHaveLength(0);
  expect(await Promise.all([1, 2, 3].map(() => razorpayWebhook(gym, body, sign(body, "hook"))))).toEqual([200, 200, 200]);
  expect(await q("SELECT method, amount_paise FROM payments")).toEqual([{ method: "razorpay", amount_paise: 100000 }]); expect(await q("SELECT 1 FROM messages WHERE template='gym_receipt'")).toHaveLength(1);
});
it("answers the WhatsApp menu, books a trial, and honours STOP", async () => {
  await q("INSERT INTO trial_slots (gym_id,weekday,starts_at,capacity) SELECT $1,d,'23:59',2 FROM generate_series(0,6) d", [gym]);
  const say = async (m: object, id: string = randomUUID(), from = "919833333333") => { const b = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "555" }, contacts: [{ profile: { name: "Ravi" } }], messages: [{ id, from, ...m }] } }] }] }), n = got.length, s = await whatsappWebhook(b, `sha256=${sign(b, "app")}`); expect(s).toBe(200); return got.slice(n).map((x) => x.body); };
  const t = (body: string) => ({ type: "text", text: { body } });
  expect((await say(t("hi")))[0].interactive.type).toBe("list"); expect((await say(t("Timings")))[0].text.body).toBe("6 to 10"); expect((await say(t("fees")))[0].text.body).toContain("Week: ₹1,000");
  const slot = (await say(t("trial")))[0].interactive.action.sections[0].rows[0].id; expect((await say({ type: "interactive", interactive: { list_reply: { id: slot } } }))[0].text.body).toContain("booked"); expect(await q("SELECT source, status FROM enquiries")).toEqual([{ source: "whatsapp", status: "trial_booked" }]);
  expect(await say(t("hi"), "same")).toHaveLength(1); expect(await say(t("hi"), "same")).toHaveLength(0);
  await say(t("STOP"), "stop", "919811111111"); expect((await q("SELECT whatsapp_opt_in AS o FROM members WHERE id=$1", [member]))[0]!.o).toBe(false);
  const bad = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "555" } } }] }] }); expect(await whatsappWebhook(bad, "sha256=00")).toBe(401);
});
it("pushes to phones and forgets ones that are gone", async () => {
  await q("DELETE FROM messages"); await q("INSERT INTO push_subscriptions (gym_id,user_id,endpoint,p256dh,auth) VALUES ($1,$2,'https://a','p','a'),($1,$2,'https://gone','p','a')", [gym, user]);
  await schedule(noon()); const sent: string[] = [];
  await deliver(async (s, b) => { if (s.endpoint === "https://gone") throw Object.assign(new Error("gone"), { statusCode: 410 }); sent.push(JSON.parse(b).body); });
  expect(sent).toHaveLength(1); expect(sent[0]).toContain("Hi Asha, your Iron membership ends on"); expect(await q("SELECT endpoint FROM push_subscriptions")).toEqual([{ endpoint: "https://a" }]);
});

import * as webpush from "web-push";
import { withGym, withSystem } from "../lib/db";
import { day } from "../lib/format";
import { Permanent, secrets, sendWhatsApp } from "./connections";
import { fill, notify, notifyMember, TEMPLATES, type Template } from "./notify";
/** Queues whatever is due for each gym. Runs every few minutes; each message has a key that lets it go out only once. */
export async function schedule(at?: Date) {
  const gyms = (await withSystem((tx) => tx.query("SELECT id, timezone, review_url, (coalesce($1,now()) AT TIME ZONE timezone)::date::text AS today, extract(hour FROM coalesce($1,now()) AT TIME ZONE timezone)::int AS hour FROM gyms WHERE is_active", [at ?? null]))).rows;
  for (const g of gyms) try {
    await withGym(g.id, async (tx) => {
      if (g.hour >= 9 && g.hour < 20) {
        const ending = (await tx.query("SELECT member_id, max(ends_on)::text AS ends FROM memberships WHERE cancelled_at IS NULL GROUP BY 1 HAVING max(ends_on) - $1::date IN (7,3,0)", [g.today])).rows;
        for (const r of ending) await notifyMember(tx, g.id, r.member_id, "gym_renewal", { date: day(r.ends) }, `renewal:${r.member_id}:${g.today}`);
        const away = (await tx.query("SELECT m.id, (m.last_visit_at AT TIME ZONE $2)::date::text AS seen FROM members m WHERE deleted_at IS NULL AND (m.last_visit_at AT TIME ZONE $2)::date BETWEEN $1::date - 20 AND $1::date - 10 AND EXISTS (SELECT 1 FROM memberships s WHERE s.member_id=m.id AND cancelled_at IS NULL AND $1::date BETWEEN starts_on AND ends_on)", [g.today, g.timezone])).rows;
        for (const r of away) await notifyMember(tx, g.id, r.id, "gym_winback", {}, `winback:${r.id}:${r.seen}`);
        const trials = (await tx.query("SELECT b.id, e.name, e.phone, to_char(b.trial_on,'FMDay') || ' at ' || to_char(s.starts_at,'FMHH12:MI am') AS when FROM trial_bookings b JOIN enquiries e ON e.id=b.enquiry_id JOIN trial_slots s ON s.id=b.slot_id WHERE b.status='booked' AND b.trial_on = $1::date + 1", [g.today])).rows;
        for (const r of trials) await notify(tx, g.id, { name: r.name, phone: r.phone }, "gym_trial", { when: r.when }, `trial:${r.id}`);
        if (g.review_url) for (const r of (await tx.query("SELECT member_id FROM check_ins GROUP BY 1 HAVING count(*) >= 12 AND max(visit_on) >= $1::date - 1", [g.today])).rows) await notifyMember(tx, g.id, r.member_id, "gym_review", { link: g.review_url }, `review:${r.member_id}`);
      }
      if (g.hour >= 21) {
        const d = (await tx.query("SELECT (SELECT coalesce(sum(amount_paise),0)::bigint FROM payments WHERE voided_at IS NULL AND (paid_at AT TIME ZONE $2)::date=$1) AS paise, (SELECT count(*) FROM check_ins WHERE visit_on=$1) AS visits, (SELECT count(*) FROM enquiries WHERE (created_at AT TIME ZONE $2)::date=$1) AS leads", [g.today, g.timezone])).rows[0];
        for (const o of (await tx.query("SELECT id, name, login FROM users WHERE role='owner' AND is_active")).rows) await notify(tx, g.id, { userId: o.id, name: o.name, phone: /^[6-9]\d{9}$/.test(o.login) ? o.login : null }, "gym_summary", { amount: `₹${(d.paise / 100).toLocaleString("en-IN")}`, checkins: String(d.visits), leads: String(d.leads) }, `summary:${o.id}:${g.today}`);
      }
    });
  } catch (e) { console.error("schedule failed for gym", g.id, (e as Error).message); }
}
type Push = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, body: string) => Promise<unknown>;
const realPush: Push = (s, b) => webpush.sendNotification(s, b, { TTL: 86400, timeout: 10_000, vapidDetails: { subject: process.env.VAPID_SUBJECT ?? process.env.APP_URL!, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! } });
/** Sends due messages. Several workers can run at once; a crashed worker's messages are picked up after two minutes. */
export async function deliver(push: Push = realPush): Promise<number> {
  const due = (await withSystem((tx) => tx.query("UPDATE messages SET status='sending', attempts=attempts+1, next_attempt_at=now()+interval '2 minutes' WHERE id IN (SELECT id FROM messages WHERE status IN ('queued','sending') AND next_attempt_at <= now() ORDER BY next_attempt_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING *"))).rows;
  await Promise.all(due.map(async (m) => {
    const t = m.template as Template;
    try {
      let id: string | null = null;
      if (m.channel === "whatsapp") {
        const g = await withGym(m.gym_id, async (tx) => ({ ...(await tx.query("SELECT whatsapp_phone_id AS phone FROM gyms")).rows[0], token: (await secrets(tx, m.gym_id)).waToken })); if (!g.phone || !g.token) throw new Permanent("WhatsApp isn't connected");
        id = await sendWhatsApp(g.phone, g.token, m.recipient, { type: "template", template: { name: t, language: { code: "en" }, components: [{ type: "body", parameters: TEMPLATES[t].params.map((p) => ({ type: "text", text: m.payload[p] })) }] } });
      } else {
        const subs = (await withGym(m.gym_id, (tx) => tx.query("SELECT * FROM push_subscriptions WHERE user_id=$1", [m.recipient]))).rows; let sent = 0, last: Error | null = null;
        for (const s of subs) try { await push({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: TEMPLATES[t].title, body: fill(t, m.payload), url: TEMPLATES[t].url })); sent++; }
          catch (e) { if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await withGym(m.gym_id, (tx) => tx.query("DELETE FROM push_subscriptions WHERE id=$1", [s.id])); else last = e as Error; }
        if (!sent) throw last ?? new Permanent("No phone has notifications on");
      }
      await withSystem((tx) => tx.query("UPDATE messages SET status='sent', provider_id=$2, error=NULL WHERE id=$1", [m.id, id]));
    } catch (e) {
      const stop = e instanceof Permanent || m.attempts >= 5;
      await withSystem((tx) => tx.query("UPDATE messages SET status=$2, error=$3, next_attempt_at=now()+make_interval(secs=>$4) WHERE id=$1", [m.id, stop ? "failed" : "queued", (e as Error).message.slice(0, 300), 30 * 4 ** (m.attempts - 1) * (0.8 + Math.random() * 0.4)]));
    }
  }));
  return due.length;
}

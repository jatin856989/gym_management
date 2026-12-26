import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { day, inr } from "../../../lib/format";
import { can } from "../../../server/auth";
import { asGym, currentSession } from "../../../server/session";
type Row = { id: string; name: string; phone: string; ends_on: string; away: number | null };
const wa = (m: Row, text: string) => `https://wa.me/91${m.phone}?text=${encodeURIComponent(text)}`;
export default async function Today() {
  const user = await currentSession();
  if (user && !can(user.role, "reports.read")) redirect("/");
  const { t, renewals, atRisk, days, leads, gym } = await asGym("reports.read", async (tx, s) => {
    const t = (await tx.query(`WITH g AS (SELECT timezone tz, (now() AT TIME ZONE timezone)::date d FROM gyms WHERE id=$1)
      SELECT (SELECT coalesce(sum(greatest(i.total_paise - coalesce(p.paid,0),0)),0)::bigint FROM invoices i LEFT JOIN (SELECT invoice_id, sum(amount_paise) paid FROM payments WHERE voided_at IS NULL GROUP BY 1) p ON p.invoice_id=i.id WHERE i.cancelled_at IS NULL) dues,
        (SELECT count(*) FROM check_ins, g WHERE visit_on = d) checkins, (SELECT count(DISTINCT member_id) FROM memberships, g WHERE cancelled_at IS NULL AND d BETWEEN starts_on AND ends_on) active, (SELECT d FROM g) today`, [s.gymId])).rows[0];
    const current = `SELECT m.id, m.name, m.phone, $1::date - (m.last_visit_at AT TIME ZONE 'Asia/Kolkata')::date AS away, coalesce(m.last_visit_at, m.joined_on) AS seen, max(s.ends_on) ends_on FROM members m JOIN memberships s ON s.member_id=m.id AND s.cancelled_at IS NULL WHERE m.deleted_at IS NULL GROUP BY m.id`;
    return { t, gym: (await tx.query("SELECT name FROM gyms")).rows[0].name as string,
      renewals: (await tx.query(`SELECT * FROM (${current}) x WHERE ends_on BETWEEN $1::date AND $1::date + 7 ORDER BY ends_on LIMIT 6`, [t.today])).rows as Row[],
      atRisk: (await tx.query(`SELECT * FROM (${current}) x WHERE ends_on >= $1::date AND seen < now() - interval '10 days' ORDER BY seen LIMIT 6`, [t.today])).rows as Row[],
      days: (await tx.query(`SELECT d::date::text AS d, to_char(d,'FMDD') AS label, coalesce(sum(p.amount_paise),0)::bigint AS paise FROM gyms g, generate_series($1::date - 13, $1::date, '1 day') d LEFT JOIN payments p ON p.voided_at IS NULL AND p.paid_at >= d::date::timestamp AT TIME ZONE 'Asia/Kolkata' AND p.paid_at < (d::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata' GROUP BY d ORDER BY d`, [t.today])).rows as { d: string; label: string; paise: number }[],
      leads: (await tx.query("SELECT id, name, phone, goal, score FROM enquiries WHERE status NOT IN ('won','lost') AND next_follow_up_on <= $1 ORDER BY score DESC LIMIT 5", [t.today])).rows };
  });
  const max = Math.max(1, ...days.map((d) => d.paise)), total = days.reduce((n, d) => n + d.paise, 0), now = days.at(-1)!.paise;
  const list = (title: string, rows: Row[], note: (m: Row) => string, text: (m: Row) => string, empty: string) => <section className="card"><h2>{title}</h2>{rows.length ? <ul className="mt-2 divide-y divide-line">{rows.map((m) => <li key={m.id} className="flex items-center gap-2 py-2.5"><Link href={`/members/${m.id}`} className="min-w-0 flex-1"><span className="block truncate font-medium">{m.name}</span><span className="text-sm text-dim">{note(m)}</span></Link><a className="icon-btn" href={wa(m, text(m))} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${m.name}`}><MessageCircle size={19} className="text-green" /></a><a className="icon-btn" href={`tel:+91${m.phone}`} aria-label={`Call ${m.name}`}><Phone size={19} /></a></li>)}</ul> : <p className="mt-2 text-dim">{empty}</p>}</section>;
  return <><h1 className="mb-6">Today</h1><div className="grid gap-4 lg:grid-cols-3">
    <section className="rounded-2xl bg-yellow p-5 text-ink lg:col-span-2"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">Collected today</h2><p className="num text-6xl">{inr(now)}</p></div><p className="font-medium">{inr(total)} in 14 days</p></div>
      <div className="mt-6 flex h-36 items-end gap-1.5" role="img" aria-label={`Money collected each day for 14 days, ${inr(total)} in total`}>{days.map((d, i) => <div key={d.d} title={`${day(d.d)}: ${inr(d.paise)}`} className="flex h-full flex-1 flex-col justify-end gap-1 text-center text-xs font-medium"><div className={`rounded-t ${i === 13 ? "bg-red" : "bg-ink"}`} style={{ height: `${Math.max(2, (d.paise / max) * 85)}%` }} />{d.label}</div>)}</div></section>
    <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1">{[["Check-ins", t.checkins, "text-chalk"], ["Active members", t.active, "text-chalk"], ["Dues to collect", inr(t.dues), "text-alert"]].map(([k, v, c]) => <div key={k} className="card flex flex-col-reverse justify-end lg:flex-row-reverse lg:items-center lg:justify-between"><dt className="text-sm text-dim lg:order-1 lg:text-base">{k}</dt><dd className={`num text-2xl md:text-4xl ${c}`}>{v}</dd></div>)}</dl>
    <section className="card"><div className="flex items-baseline justify-between"><h2>Call today</h2><Link href="/leads" className="py-2 text-sm font-medium text-yellow">All leads</Link></div>{leads.length ? <ul className="mt-2 divide-y divide-line">{leads.map((l) => <li key={l.id} className="flex items-center gap-3 py-2.5"><span className="num w-9 text-2xl text-yellow" title="Lead score">{l.score}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.name}</span><span className="text-sm text-dim">{l.goal ?? "No goal given"}</span></span><a className="icon-btn" href={`tel:+91${l.phone}`} aria-label={`Call ${l.name}`}><Phone size={19} /></a></li>)}</ul> : <p className="mt-2 text-dim">All calls are done for today.</p>}</section>
    {list("Renewals this week", renewals, (m) => `Ends ${day(m.ends_on)}`, (m) => `Hi ${m.name}, your ${gym} membership ends on ${day(m.ends_on)}. Would you like to renew?`, "Nobody's plan ends this week.")}
    {list("Stopped coming", atRisk, (m) => (m.away === null ? "Never visited" : `Last seen ${m.away} days ago`), (m) => `Hi ${m.name}, we've missed you at ${gym}! Want help getting back into your routine?`, "Everyone with a plan has visited in the last 10 days.")}</div></>;
}

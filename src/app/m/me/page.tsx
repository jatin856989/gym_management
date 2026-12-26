import { env } from "../../../lib/env";
import { PushToggle } from "../../../ui/push";
import { day, inr } from "../../../lib/format";
import Link from "next/link";
import { addTestimonial } from "../../../server/member-actions";
import { ActionForm } from "../../form";
import { Invite } from "./extras";
import { logoutAction } from "../../../server/actions";
import * as fit from "../../../server/fitness";
import { asGym } from "../../../server/session";
export default async function MePage() {
  const d = await asGym("self.use", async (tx, s) => { const m = await fit.me(tx, s.userId); return { m, gym: (await tx.query("SELECT name, slug FROM gyms")).rows[0], friends: (await tx.query("SELECT count(*)::int AS n FROM members WHERE referred_by=$1", [m.id])).rows[0].n as number,
    plan: (await tx.query("SELECT p.name, s.ends_on, s.ends_on - $2::date AS left, s.ends_on - s.starts_on + 1 AS total FROM memberships s JOIN plans p ON p.id=s.plan_id WHERE member_id=$1 AND cancelled_at IS NULL ORDER BY ends_on DESC LIMIT 1", [m.id, m.today])).rows[0],
    bills: (await tx.query("SELECT i.id, number, issued_on, total_paise, total_paise - coalesce((SELECT sum(amount_paise) FROM payments p WHERE p.invoice_id=i.id AND voided_at IS NULL),0)::bigint AS due FROM invoices i WHERE member_id=$1 AND cancelled_at IS NULL ORDER BY created_at DESC LIMIT 12", [m.id])).rows }; });
  return <><h1>{d.m.name}</h1><section className="rounded-2xl bg-blue p-5 text-ink">{d.plan ? <><p className="font-medium">{d.plan.name} membership</p><p className="num text-5xl">{d.plan.left >= 0 ? `${d.plan.left} days left` : "Expired"}</p><div className="mt-3 h-2 rounded-full bg-ink/25"><div className="h-2 rounded-full bg-ink" style={{ width: `${Math.min(100, Math.max(0, (d.plan.left / d.plan.total) * 100))}%` }} /></div><p className="mt-2">{d.plan.left >= 0 ? "Ends" : "Ended"} {day(d.plan.ends_on)}</p></> : <p>No plan yet. Speak to the front desk to start.</p>}</section>
    <section className="card"><h2>Bring a friend</h2><p className="mt-1 text-dim">Ask them to give this code when they join.</p><p className="num mt-2 text-3xl text-yellow">{d.m.referral_code}</p>{d.friends > 0 && <p className="mt-1">{d.friends} {d.friends === 1 ? "friend has" : "friends have"} joined through you.</p>}<Invite gym={d.gym.name} url={`${env().APP_URL}/g/${d.gym.slug}?ref=${d.m.referral_code}`} /></section>
    <PushToggle publicKey={env().VAPID_PUBLIC_KEY ?? ""} />
    <section className="card"><h2 className="mb-3">Tell us how it's going</h2><ActionForm quiet action={addTestimonial} submit="Send review" fields={[{ name: "rating", label: "Rating", options: ["5", "4", "3", "2", "1"].map((v) => ({ value: v, label: `${v} out of 5` })) }, { name: "body", label: "Your review" }]}><label className="flex gap-2 text-sm"><input type="checkbox" name="consent" /> The gym may post this publicly with my first name</label></ActionForm></section>
    <section><h2 className="mb-3">Bills</h2>{d.bills.length ? <ul className="card divide-y divide-line py-0">{d.bills.map((b) => <li key={b.id} className="flex justify-between py-3"><a href={`/invoice/${b.id}`}><span className="underline underline-offset-4">{b.number}</span><span className="block text-sm text-dim">{day(b.issued_on)}</span></a><span className="text-right tabular-nums">{inr(b.total_paise)}<span className={`block text-sm ${b.due > 0 ? "text-alert" : "text-green"}`}>{b.due > 0 ? `${inr(b.due)} due` : "Paid"}</span></span></li>)}</ul> : <p className="card text-dim">No bills yet.</p>}</section>
    <Link href="/account" className="btn-quiet w-full">Password and two-step login</Link>
    <form action={logoutAction}><button className="btn-quiet w-full">Log out</button></form></>;
}

import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { day, inr } from "../../../../lib/format";
import { deskCheckInAction, payAction, sellPlanAction } from "../../../../server/actions";
import { can } from "../../../../server/auth";
import { razorpayLink } from "../../../../server/manage-actions";
import { createLoginAction } from "../../../../server/lead-actions";
import { asGym } from "../../../../server/session";
import { ActionForm } from "../../../form";
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await asGym("members.read", async (tx, s) => {
    const m = (await tx.query("SELECT id, name, phone FROM members WHERE id=$1 AND deleted_at IS NULL", [id])).rows[0];
    if (!m) return null;
    const money = can(s.role, "payments.write");
    return { m, money, desk: can(s.role, "checkin.write"),
      last: (await tx.query("SELECT p.name, s.ends_on FROM memberships s JOIN plans p ON p.id=s.plan_id WHERE s.member_id=$1 AND s.cancelled_at IS NULL ORDER BY s.ends_on DESC LIMIT 1", [id])).rows[0],
      visits: (await tx.query("SELECT count(*) n FROM check_ins WHERE member_id=$1", [id])).rows[0].n,
      plans: money ? (await tx.query("SELECT id, name, price_paise FROM plans WHERE is_active ORDER BY duration_days")).rows : [],
      invoices: money ? (await tx.query("SELECT i.id, i.number, i.description, i.total_paise, i.issued_on, i.total_paise - coalesce((SELECT sum(amount_paise) FROM payments p WHERE p.invoice_id=i.id AND voided_at IS NULL),0)::bigint AS due FROM invoices i WHERE member_id=$1 AND cancelled_at IS NULL ORDER BY i.created_at DESC LIMIT 20", [id])).rows : [] };
  });
  if (!d) notFound();
  return <><h1>{d.m.name}</h1><p className="mb-6 text-dim">{d.m.phone}. {d.last ? `${d.last.name} plan until ${day(d.last.ends_on)}` : "No plan yet"}. {d.visits} visits.</p>
    <div className="grid items-start gap-6 md:grid-cols-2"><div className="space-y-6">
      {d.desk && <section className="card"><h2 className="mb-3 ">Check in</h2><ActionForm action={deskCheckInAction} hidden={{ memberId: id }} submit="Check in now" /></section>}
      {d.desk && <section className="card"><h2 className="mb-3">App login</h2><p className="mb-3 text-dim">Gives the member a new password for the app. Any old password stops working.</p><ActionForm action={createLoginAction} hidden={{ memberId: id }} submit="Create login" /></section>}
      {d.money && <section className="card"><h2 className="mb-3 font-semibold">Sell or renew a plan</h2><ActionForm action={sellPlanAction} hidden={{ memberId: id }} submit="Create invoice" fields={[{ name: "planId", label: "Plan", options: d.plans.map((p) => ({ value: p.id, label: `${p.name}, ${inr(p.price_paise)}` })) }, { name: "discountPaise", label: "Discount (₹)", inputMode: "decimal" }]} /></section>}</div>
      {d.money && <section><h2 className="mb-2 font-semibold">Invoices</h2>{d.invoices.length ? <ul className="space-y-3">{d.invoices.map((i) => <li key={i.id} className="card"><div className="flex justify-between"><a href={`/invoice/${i.id}`} className="font-medium underline underline-offset-4">{i.number}</a><span className="tabular-nums">{inr(i.total_paise)}</span></div><p className="text-sm text-dim">{i.description}</p>
        {i.due > 0 ? <details className="mt-2"><summary className="cursor-pointer py-2 text-alert">{inr(i.due)} due. Record payment</summary><ActionForm key={i.due} action={payAction} hidden={{ memberId: id, invoiceId: i.id, idempotencyKey: randomUUID() }} submit="Record payment" fields={[{ name: "amountPaise", label: "Amount (₹)", inputMode: "decimal", defaultValue: String(i.due / 100) }, { name: "method", label: "Method", options: [["upi", "UPI"], ["cash", "Cash"], ["card", "Card"], ["bank_transfer", "Bank transfer"]].map(([value, label]) => ({ value: value!, label: label! })) }]} /><div className="mt-3"><ActionForm quiet action={razorpayLink} hidden={{ invoiceId: i.id }} submit="Create Razorpay link" /></div></details> : <p className="mt-2 text-sm text-green">Paid</p>}</li>)}</ul> : <p className="card text-dim">No invoices yet.</p>}</section>}</div></>;
}

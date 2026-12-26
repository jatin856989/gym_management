import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { withGym } from "../../../lib/db";
import { day, inr } from "../../../lib/format";
import { can } from "../../../server/auth";
import { currentSession } from "../../../server/session";
import { Print } from "./print";
type Party = { name: string; address?: string; phone?: string; gstin?: string | null; stateCode: string };
export default async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await currentSession();
  if (!s) redirect("/login");
  if (!s.gymId || !z.uuid().safeParse(id).success) notFound();
  // Members can open only their own invoices.
  const i = await withGym(s.gymId, async (tx) => (await tx.query("SELECT i.*, coalesce((SELECT sum(amount_paise) FROM payments p WHERE p.invoice_id=i.id AND voided_at IS NULL),0)::bigint AS paid FROM invoices i JOIN members m ON m.id=i.member_id WHERE i.id=$1 AND ($2 OR m.user_id=$3)", [id, can(s.role, "payments.write"), s.userId])).rows[0]);
  if (!i) notFound();
  const a = i.seller as Party, b = i.buyer as Party, half = Number(i.gst_rate) / 2, tax = ([["CGST", half, i.cgst_paise], ["SGST", half, i.sgst_paise], ["IGST", Number(i.gst_rate), i.igst_paise]] as const).filter((t) => t[2] > 0);
  const party = (p: Party) => <><p className="text-lg font-semibold">{p.name}</p>{p.address && <p>{p.address}</p>}{p.phone && <p>{p.phone}</p>}{p.gstin && <p>GSTIN: {p.gstin}</p>}<p>State code: {p.stateCode}</p></>;
  return <main className="mx-auto max-w-2xl p-4 print:p-0"><Print /><article className="rounded-2xl bg-white p-6 text-neutral-900 sm:p-10 print:rounded-none"><header className="flex flex-wrap justify-between gap-6"><div>{party(a)}</div><div className="sm:text-right"><h1>{a.gstin ? "Tax invoice" : "Invoice"}</h1><p className="mt-2 font-semibold">{i.number}</p><p>{day(i.issued_on)}</p></div></header><section className="mt-8"><h2 className="text-base">Billed to</h2>{party(b)}</section>
    <table className="mt-8 w-full tabular-nums"><thead><tr className="border-b-2 border-neutral-900 text-left"><th className="py-2">Description</th><th className="text-right">Amount</th></tr></thead><tbody><tr className="border-b border-neutral-300"><td className="py-3">{i.description}{a.gstin && <span className="block text-sm">SAC 999723</span>}</td><td className="text-right">{inr(i.taxable_paise)}</td></tr>{tax.map(([n, r, v]) => <tr key={n}><td className="pt-2">{n} at {r}%</td><td className="pt-2 text-right">{inr(v)}</td></tr>)}</tbody><tfoot><tr className="text-xl font-bold"><td className="pt-4">Total</td><td className="pt-4 text-right">{inr(i.total_paise)}</td></tr><tr><td>Paid</td><td className="text-right">{inr(i.paid)}</td></tr><tr className="font-semibold"><td>Balance due</td><td className="text-right">{inr(Math.max(0, i.total_paise - i.paid))}</td></tr></tfoot></table>{i.discount_paise > 0 && <p className="mt-4 text-sm">Includes a discount of {inr(i.discount_paise)}.</p>}</article></main>;
}

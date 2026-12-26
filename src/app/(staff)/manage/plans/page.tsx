import { inr } from "../../../../lib/format";
import { savePlan, setActive } from "../../../../server/manage-actions";
import { asGym } from "../../../../server/session";
import { ActionForm } from "../../../form";
export default async function Plans() {
  const rows = (await asGym("settings.write", (tx) => tx.query("SELECT p.id, p.name, p.duration_days, p.price_paise, p.is_active, (SELECT count(DISTINCT member_id) FROM memberships m WHERE m.plan_id=p.id AND cancelled_at IS NULL AND ends_on >= current_date) AS n FROM plans p ORDER BY is_active DESC, duration_days"))).rows;
  return <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]"><ul className="grid gap-4 sm:grid-cols-2">{rows.map((p) => <li key={p.id} className={`card ${p.is_active ? "" : "opacity-60"}`}><h2>{p.name}</h2><p className="num mt-1 text-4xl text-yellow">{inr(p.price_paise)}</p><p className="mb-3 text-dim">{p.duration_days} days. {p.n} active members.</p><ActionForm quiet action={setActive} hidden={{ kind: "plans", id: p.id, on: String(!p.is_active) }} submit={p.is_active ? "Stop selling" : "Sell again"} /></li>)}</ul>
    <section className="card"><h2 className="mb-3">Add a plan</h2><ActionForm action={savePlan} submit="Add plan" fields={[{ name: "name", label: "Name" }, { name: "days", label: "Length in days", inputMode: "numeric" }, { name: "price", label: "Price with GST (₹)", inputMode: "decimal" }, { name: "gst", label: "GST rate %", inputMode: "decimal", defaultValue: 5, hint: "Only charged when you've added a GSTIN. Check the right rate with your accountant." }]} /></section></div>;
}

import { asGym } from "../../../server/session";
import { can } from "../../../server/auth";
import { addLeadAction } from "../../../server/lead-actions";
import { SOURCES } from "../../../server/leads";
import { ActionForm } from "../../form";
import { Card, type Lead } from "./card";
const COLS = [["new", "New", "bg-red"], ["contacted", "Contacted", "bg-blue"], ["trial_booked", "Trial booked", "bg-yellow"], ["trial_done", "Trial done", "bg-green"]] as const;
export default async function Leads() {
  const d = await asGym("leads.write", async (tx, s) => ({ convert: can(s.role, "members.write"), slug: (await tx.query("SELECT slug FROM gyms")).rows[0].slug as string,
    rows: (await tx.query(`SELECT e.id, e.name, e.phone, e.goal, e.source, e.status, e.score, e.next_follow_up_on - (now() AT TIME ZONE g.timezone)::date AS due FROM enquiries e JOIN gyms g ON g.id=e.gym_id WHERE status NOT IN ('won','lost') ORDER BY (next_follow_up_on <= (now() AT TIME ZONE g.timezone)::date) DESC, score DESC LIMIT 200`)).rows as (Lead & { status: string })[] }));
  const due = d.rows.filter((r) => r.due !== null && r.due <= 0).length;
  return <><header className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1>Leads</h1><p className="mt-1 text-dim">{due ? `${due} to call today. Highest scores first.` : "All calls are done for today."}</p></div><a href={`/g/${d.slug}`} className="btn-quiet">Open public enquiry page</a></header>
    <details className="card mb-6"><summary className="py-1 font-semibold">Add an enquiry</summary><div className="mt-3 max-w-md"><ActionForm action={addLeadAction} submit="Add enquiry" fields={[{ name: "name", label: "Name" }, { name: "phone", label: "Mobile number", inputMode: "tel" }, { name: "goal", label: "Goal" }, { name: "source", label: "How did they find you?", options: ["walk_in", "referral", "whatsapp", "web", "qr"].map((v) => ({ value: v, label: SOURCES[v as keyof typeof SOURCES] })) }]} /></div></details>
    <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 xl:mx-0 xl:grid xl:grid-cols-4 xl:px-0">{COLS.map(([k, label, color]) => { const rows = d.rows.filter((r) => r.status === k); return <section key={k} className="w-72 shrink-0 snap-start xl:w-auto"><h2 className="mb-3 flex items-center gap-2 text-xl"><span className={`h-6 w-2 rounded-sm ${color}`} />{label} <span className="text-dim">{rows.length}</span></h2>{rows.length ? <ul className="space-y-3">{rows.map((l) => <Card key={l.id} lead={l} convert={d.convert} />)}</ul> : <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-dim">Nobody here right now.</p>}</section>; })}</div></>;
}

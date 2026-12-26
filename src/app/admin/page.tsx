import { redirect } from "next/navigation";
import { withSystem } from "../../lib/db";
import { day } from "../../lib/format";
import { logoutAction } from "../../server/actions";
import { FLAGS } from "../../server/flags";
import { addGym, resetOwner, setFlag } from "../../server/manage-actions";
import { currentSession } from "../../server/session";
import { ActionForm } from "../form";
export default async function Admin() {
  const s = await currentSession(); if (!s) redirect("/login"); if (s.role !== "admin") redirect("/"); if (s.mustChangePassword) redirect("/account");
  const gyms = (await withSystem((tx) => tx.query("SELECT g.id, (SELECT coalesce(array_agg(key),'{}') FROM feature_flags f WHERE f.gym_id=g.id AND NOT enabled) AS off, g.name, g.slug, g.created_at::date AS since, (SELECT count(*) FROM members m WHERE m.gym_id=g.id AND deleted_at IS NULL) AS members, (SELECT count(*) FROM check_ins c WHERE c.gym_id=g.id AND visit_on > current_date - 7) AS visits FROM gyms g WHERE g.is_active ORDER BY g.created_at DESC"))).rows;
  return <main className="mx-auto max-w-6xl px-4 py-8"><header className="mb-6 flex items-center justify-between"><h1>Gyms on the platform</h1><div className="flex gap-2"><a href="/account" className="btn-quiet">Security</a><form action={logoutAction}><button className="btn-quiet">Log out</button></form></div></header><div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]"><ul className="space-y-3">{gyms.map((g) => <li key={g.id} className="card grid items-center gap-4 sm:grid-cols-[1fr_auto]"><div><h2>{g.name}</h2><p className="text-dim">Gym code {g.slug}. Since {day(g.since)}.</p><p className="mt-1">{g.members} members, {g.visits} check-ins in 7 days</p><div className="mt-3 flex flex-wrap gap-2">{Object.entries(FLAGS).map(([k, l]) => { const on = !g.off.includes(k); return <ActionForm key={k} quiet action={setFlag} hidden={{ id: g.id, key: k, on: String(!on) }} submit={`${l}: ${on ? "on" : "off"}`} />; })}</div></div><ActionForm quiet action={resetOwner} hidden={{ id: g.id }} submit="Reset owner password" /></li>)}</ul><section className="card"><h2 className="mb-3">Add a gym</h2><ActionForm action={addGym} submit="Add gym" fields={[{ name: "name", label: "Gym name" }, { name: "slug", label: "Gym code", hint: "Members type this to log in, like iron-house" }, { name: "state_code", label: "GST state code", inputMode: "numeric", hint: "27 is Maharashtra" }, { name: "owner", label: "Owner's name" }, { name: "phone", label: "Owner's mobile", inputMode: "tel" }]} /></section></div></main>;
}

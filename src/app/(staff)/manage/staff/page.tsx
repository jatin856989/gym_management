import { addStaff, toggleStaff } from "../../../../server/manage-actions";
import { asGym } from "../../../../server/session";
import { ActionForm } from "../../../form";
const ROLES: Record<string, string> = { owner: "Owner", manager: "Manager", front_desk: "Front desk", sales: "Sales", trainer: "Trainer" };
export default async function Staff() {
  const rows = (await asGym("staff.write", (tx) => tx.query("SELECT id, name, login, role, is_active FROM users WHERE role<>'member' ORDER BY role='owner' DESC, is_active DESC, name"))).rows;
  return <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]"><ul className="space-y-3">{rows.map((u) => <li key={u.id} className={`card flex items-center gap-4 ${u.is_active ? "" : "opacity-60"}`}><div className="flex-1"><p className="font-semibold">{u.name}</p><p className="text-sm text-dim">{ROLES[u.role]}. Logs in with {u.login}.</p></div>{u.role !== "owner" && <div><ActionForm quiet action={toggleStaff} hidden={{ id: u.id }} submit={u.is_active ? "Turn off login" : "Turn on login"} /></div>}</li>)}</ul>
    <section className="card"><h2 className="mb-3">Add staff</h2><ActionForm action={addStaff} submit="Create login" fields={[{ name: "name", label: "Name" }, { name: "phone", label: "Mobile number", inputMode: "tel" }, { name: "role", label: "Role", options: Object.entries(ROLES).slice(1).map(([value, label]) => ({ value, label })) }]} /></section></div>;
}

import { importMembers } from "../../../../server/manage-actions";
import { asGym } from "../../../../server/session";
import { ActionForm } from "../../../form";
export default async function Import() {
  const plans = (await asGym("members.write", (tx) => tx.query("SELECT name FROM plans WHERE is_active ORDER BY duration_days"))).rows.map((p) => p.name).join(", ");
  return <section className="card max-w-xl space-y-4"><h2>Import from Excel or CSV</h2><p>The first row needs headings. <b>Name</b> and <b>Phone</b> are required. Add <b>Plan</b> and <b>Expiry</b> to bring over running memberships.</p><p className="text-dim">Your plan names: {plans || "none yet"}. Write dates as 31/03/2027. People already in your list are skipped, so you can safely import the same file again.</p><ActionForm action={importMembers} submit="Import members" fields={[{ name: "file", label: "File", type: "file", accept: ".xlsx,.csv" }]} /></section>;
}

import { redirect } from "next/navigation";
import { can } from "../../../server/auth";
import { saveSettings } from "../../../server/manage-actions";
import { asGym, currentSession } from "../../../server/session";
import { ActionForm } from "../../form";
export default async function Settings() {
  const u = await currentSession(); if (u && !can(u.role, "settings.write")) redirect("/manage/classes");
  const g = (await asGym("settings.write", (tx) => tx.query("SELECT * FROM gyms"))).rows[0], v = (k: string) => (g[k] ?? "") as string;
  return <section className="card max-w-xl"><h2 className="mb-3">Gym details</h2><ActionForm key={JSON.stringify(g)} action={saveSettings} submit="Save settings" fields={[{ name: "name", label: "Gym name", defaultValue: v("name") }, { name: "phone", label: "Phone", inputMode: "tel", defaultValue: v("phone") }, { name: "address", label: "Address", defaultValue: v("address") }, { name: "timings", label: "Timings", defaultValue: v("timings"), hint: "For example: 6 am to 10 pm, closed on Sunday evening" }, { name: "upi_id", label: "UPI ID", defaultValue: v("upi_id") }, { name: "review_url", label: "Google review link", defaultValue: v("review_url") }, { name: "gstin", label: "GSTIN", defaultValue: v("gstin"), hint: "Leave empty if you aren't registered. Invoices then charge no GST." }, { name: "state_code", label: "GST state code", inputMode: "numeric", defaultValue: v("state_code"), hint: "27 is Maharashtra" }, { name: "invoice_prefix", label: "Invoice prefix", defaultValue: v("invoice_prefix") }]} /></section>;
}

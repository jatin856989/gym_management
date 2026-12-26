import { notFound } from "next/navigation";
import { openSlots } from "../../../server/trials";
import { withGym, withSystem } from "../../../lib/db";
import { enquireAction } from "../../../server/lead-actions";
import { Barbell } from "../../../ui/barbell";
import { ActionForm } from "../../form";
export default async function Enquire({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ via?: string; ref?: string }> }) {
  const { slug } = await params, sp = await searchParams, via = sp.via === "qr" ? "qr" : "web";
  const g = (await withSystem((tx) => tx.query("SELECT id, name, address, timings FROM gyms WHERE slug=$1 AND is_active", [slug]))).rows[0];
  if (!g) notFound();
  const slots = await withGym(g.id, openSlots);
  return <main className="mx-auto max-w-md space-y-6 px-4 py-10"><Barbell done={5} goal={5} /><header><h1 className="text-6xl">{g.name}</h1><p className="mt-3 text-lg text-dim">{g.address && `${g.address}. `}{slots.length ? "Book a free trial, or leave your number and we'll call you." : "Leave your number and we'll call you to plan your first visit."}</p>{g.timings && <p className="mt-2">{g.timings}</p>}</header>
    <div className="card"><ActionForm action={enquireAction} hidden={{ gym: slug, via, ref: String(sp.ref ?? "") }} submit={slots.length ? "Book my free trial" : "Ask for a call"} fields={[{ name: "name", label: "Your name", autoComplete: "name" }, { name: "phone", label: "Mobile number", inputMode: "tel", autoComplete: "tel-national" }, { name: "goal", label: "What is your goal?", options: ["Build muscle", "Lose fat", "Get stronger", "General fitness"].map((x) => ({ value: x, label: x })) }, ...(slots.length ? [{ name: "slot", label: "Free trial time", options: [...slots.map((s) => ({ value: `${s.id}|${s.on}`, label: s.label })), { value: "", label: "Just call me first" }] }] : [])]} /><p className="mt-3 text-sm text-dim">By sending this you agree that the gym may call or WhatsApp you about your visit.</p></div></main>;
}

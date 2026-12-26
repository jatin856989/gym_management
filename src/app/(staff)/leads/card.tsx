"use client";
import { MessageCircle, Phone } from "lucide-react";
import { useState, useTransition } from "react";
import { convertLead, logCallAction } from "../../../server/lead-actions";
export type Lead = { id: string; name: string; phone: string; goal: string | null; source: string; score: number; due: number | null };
const OUT = [["interested", "Interested"], ["no_answer", "No answer"], ["call_later", "Call later"], ["not_interested", "Not interested"]] as const;
const SOURCE: Record<string, string> = { web: "Website", qr: "QR poster", referral: "Referral", walk_in: "Walk-in", whatsapp: "WhatsApp" };
export function Card({ lead: l, convert }: { lead: Lead; convert: boolean }) {
  const [open, setOpen] = useState(false), [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  return <li className="card"><div className="flex items-start gap-3"><span className="num text-3xl text-yellow" title="Lead score">{l.score}</span><div className="min-w-0 flex-1"><p className="truncate font-semibold">{l.name}</p><p className="text-sm text-dim">{l.goal ?? "No goal given"}. {SOURCE[l.source]}.</p><p className={`text-sm ${l.due !== null && l.due < 0 ? "text-alert" : "text-dim"}`}>{l.due === null ? "" : l.due < 0 ? `Call is ${-l.due} ${l.due === -1 ? "day" : "days"} late` : l.due === 0 ? "Call today" : l.due === 1 ? "Call tomorrow" : `Call in ${l.due} days`}</p></div></div>
    <div className="mt-3 flex gap-2"><a className="icon-btn" href={`tel:+91${l.phone}`} aria-label={`Call ${l.name}`} onClick={() => setOpen(true)}><Phone size={19} /></a><a className="icon-btn" href={`https://wa.me/91${l.phone}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${l.name}`}><MessageCircle size={19} className="text-green" /></a><button className="btn-quiet flex-1" aria-expanded={open} onClick={() => setOpen(!open)}>Log call</button></div>
    {open && <div className="mt-2 grid grid-cols-2 gap-2">{OUT.map(([k, label]) => <button key={k} disabled={busy} className="btn-quiet px-2 text-sm" onClick={() => start(async () => { const e = await logCallAction(l.id, k); setError(e); if (!e) setOpen(false); })}>{label}</button>)}</div>}
    <a href={`/trials?lead=${l.id}`} className="btn-quiet mt-2 w-full">Book free trial</a>
    {convert && <form action={convertLead} className="mt-2"><input type="hidden" name="id" value={l.id} /><button className="min-h-11 w-full rounded-xl border border-line font-medium">Make a member</button></form>}<p role="alert" className="mt-1 text-sm text-alert empty:hidden">{error}</p></li>;
}

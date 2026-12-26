"use client";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
/** Bottom sheet for choosing one item, with search. Closes with Escape or the X button. */
export function Picker({ title, items, onPick, onClose }: { title: string; items: { key: string; name: string; note: string }[]; onPick: (key: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  const shown = items.filter((i) => `${i.name} ${i.note}`.toLowerCase().includes(q.toLowerCase()));
  return <dialog ref={ref} onClose={onClose} aria-label={title} className="mx-auto mt-auto mb-0 h-[80dvh] w-full max-w-lg rounded-t-3xl bg-rubber p-4 text-chalk backdrop:bg-black/70">
    <div className="flex items-center justify-between"><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><X size={20} /></button></div>
    <input className="field my-3" type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
    {shown.length ? <ul className="divide-y divide-line">{shown.map((i) => <li key={i.key}><button className="w-full py-3 text-left" onClick={() => { onPick(i.key); ref.current?.close(); }}><span className="block font-medium">{i.name}</span><span className="text-sm text-dim">{i.note}</span></button></li>)}</ul> : <p className="py-6 text-dim">Nothing matches &ldquo;{q}&rdquo;.</p>}
  </dialog>;
}
export function Stepper({ label, value, step = 1, min, max, unit = "", onChange }: { label: string; value: number; step?: number; min: number; max: number; unit?: string; onChange: (n: number) => void }) {
  return <div className="flex-1"><p className="mb-1 text-center text-xs text-dim">{label}</p><div className="flex items-center justify-between rounded-xl bg-ink"><button type="button" className="size-11 text-xl" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button><span className="num text-lg">{value}{unit}</span><button type="button" className="size-11 text-xl" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button></div></div>;
}

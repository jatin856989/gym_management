"use client";
import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EXERCISE, EXERCISES, type Move, type SplitDay } from "../../../../data/exercises";
import { saveSplit } from "../../../../server/member-actions";
import { saveProgram } from "../../../../server/programs";
import { Picker, Stepper } from "../../../../ui/picker";
export function Editor({ split, program }: { split: { id: string; name: string; days: SplitDay[] }; program?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(split.name), [days, setDays] = useState(split.days), [at, setAt] = useState(0);
  const [pick, setPick] = useState<number | "add" | null>(null), [undo, setUndo] = useState<SplitDay[] | null>(null);
  const [error, setError] = useState(""), [busy, start] = useTransition();
  const d = days[at]!;
  const patch = (p: Partial<SplitDay>) => setDays(days.map((x, i) => (i === at ? { ...x, ...p } : x)));
  const move = (i: number, p: Partial<Move>) => patch({ moves: d.moves.map((m, j) => (j === i ? { ...m, ...p } : m)) });
  const swap = (i: number, j: number) => { const m = [...d.moves]; [m[i], m[j]] = [m[j]!, m[i]!]; patch({ moves: m }); };
  const muscle = typeof pick === "number" ? EXERCISE.get(d.moves[pick]!.ex)?.muscle : null;
  return <><h1>{program ? "Edit workout plan" : "Make it yours"}</h1>
    <label className="block text-sm font-medium">Split name<input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Days">{days.map((x, i) => <button key={i} aria-pressed={i === at} onClick={() => { setAt(i); setUndo(null); }} className={`min-h-11 shrink-0 rounded-full px-4 font-medium ${i === at ? "bg-yellow text-ink" : "bg-raised"}`}>{x.name || "Unnamed"}</button>)}
      {days.length < 7 && <button className="min-h-11 shrink-0 rounded-full border border-dashed border-dim px-4" onClick={() => { setDays([...days, { name: `Day ${days.length + 1}`, moves: [] }]); setAt(days.length); }}>Add day</button>}</div>
    <div className="flex items-end gap-3"><label className="block flex-1 text-sm font-medium">Day name<input className="field" value={d.name} maxLength={40} onChange={(e) => patch({ name: e.target.value })} /></label>{days.length > 1 && <button className="icon-btn mb-0.5" aria-label={`Remove ${d.name}`} onClick={() => { setUndo(days); setDays(days.filter((_, i) => i !== at)); setAt(0); }}><Trash2 size={18} /></button>}</div>
    <ul className="space-y-3">{d.moves.map((m, i) => { const e = EXERCISE.get(m.ex)!; return <li key={`${m.ex}-${i}`} className="card space-y-3"><div className="flex items-start justify-between gap-2"><div><p className="text-lg font-semibold">{e.name}</p><p className="text-sm text-dim">{e.muscle}, {e.gear.toLowerCase()}</p></div><div className="flex gap-1"><button className="icon-btn" aria-label={`Move ${e.name} up`} disabled={!i} onClick={() => swap(i, i - 1)}><ArrowUp size={18} /></button><button className="icon-btn" aria-label={`Move ${e.name} down`} disabled={i === d.moves.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown size={18} /></button></div></div>
      <div className="flex gap-2"><Stepper label="Sets" value={m.sets} min={1} max={12} onChange={(sets) => move(i, { sets })} /><Stepper label="Reps" value={m.reps} min={1} max={200} onChange={(reps) => move(i, { reps })} /><Stepper label="Rest" unit="s" step={15} value={m.rest} min={0} max={600} onChange={(rest) => move(i, { rest })} /></div>
      <div className="flex gap-2"><button className="btn-quiet flex-1" onClick={() => setPick(i)}><Repeat size={18} aria-hidden />Swap</button><button className="btn-quiet flex-1" onClick={() => { setUndo(days); patch({ moves: d.moves.filter((_, j) => j !== i) }); }}><Trash2 size={18} aria-hidden />Remove</button></div></li>; })}</ul>
    {!d.moves.length && <p className="card text-dim">This day is empty. Add your first exercise.</p>}
    <button className="btn-quiet w-full" onClick={() => setPick("add")}><Plus size={18} aria-hidden />Add exercise</button>
    <div className="sticky bottom-20 z-10 space-y-2 bg-ink py-2">{undo && <button className="btn-quiet w-full" onClick={() => { setDays(undo); setAt(Math.min(at, undo.length - 1)); setUndo(null); }}>Undo remove</button>}<p role="alert" className="text-alert empty:hidden">{error}</p>
      <button className="btn w-full" disabled={busy} onClick={() => start(async () => { const r = await (program ? saveProgram : saveSplit)(split.id, name, days); if (r.ok) router.push(program ? "/programs" : "/m/train"); else setError(r.error); })}>{busy ? "Saving..." : "Save split"}</button></div>
    {pick !== null && <Picker title={pick === "add" ? "Add exercise" : `Swap for another ${muscle?.toLowerCase()} exercise`} onClose={() => setPick(null)}
      items={EXERCISES.filter((e) => !d.moves.some((m) => m.ex === e.key) && (!muscle || e.muscle === muscle)).map((e) => ({ key: e.key, name: e.name, note: `${e.muscle}, ${e.gear}` }))}
      onPick={(ex) => (pick === "add" ? patch({ moves: [...d.moves, { ex, sets: 3, reps: 10, rest: 90 }] }) : move(pick, { ex }))} />}</>;
}

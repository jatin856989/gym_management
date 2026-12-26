"use client";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { EXERCISE, type Muscle, type SplitDay } from "../../../../data/exercises";
import { finishWorkout } from "../../../../server/member-actions";
import { BodyMap } from "../../../../ui/body-map";
import { Share } from "./share";
import { Barbell } from "../../../../ui/barbell";
type SetRow = { weight: string; reps: string; done: boolean };
type Saved = { id: string; startedAt: number; rows: SetRow[][] };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export function Live({ splitId, dayIndex, day, last, weekDone, goal }: { splitId: string; dayIndex: number; day: SplitDay; last: Record<string, { kg: number; reps: number }>; weekDone: number; goal: number }) {
  // Saving refreshes this page with the new total, so keep the count from before the workout.
  const [before] = useState(weekDone);
  const key = `workout:${splitId}:${dayIndex}`;
  const [w, setW] = useState<Saved | null>(null), [now, setNow] = useState(0), [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [result, setResult] = useState<{ records: { ex: string; kg: number; was: number }[]; volume: number } | null>(null);
  const [error, setError] = useState(""), [busy, start] = useTransition(), buzzed = useRef(0);
  useEffect(() => {
    let saved: Saved | null = null;
    try { saved = JSON.parse(localStorage.getItem(key) ?? "null"); } catch { /* start fresh */ }
    const fits = saved && Date.now() - saved.startedAt < 12 * 3600_000 && saved.rows.length === day.moves.length && saved.rows.every((r, i) => r.length === day.moves[i]!.sets);
    setW(fits ? saved : { id: crypto.randomUUID(), startedAt: Date.now(), rows: day.moves.map((m) => Array.from({ length: m.sets }, () => ({ weight: last[m.ex] ? String(last[m.ex]!.kg) : "", reps: String(m.reps), done: false }))) });
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
    // Set up once per workout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Kept on the phone, so a locked screen or dead battery doesn't lose the workout.
  useEffect(() => { if (w && !result) try { localStorage.setItem(key, JSON.stringify(w)); } catch { /* storage is full or blocked */ } }, [w, key, result]);
  const left = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;
  useEffect(() => { if (rest && left === 0 && buzzed.current !== rest.until) { buzzed.current = rest.until; navigator.vibrate?.([200, 100, 200]); } }, [left, rest]);
  if (result) return <div className="space-y-6 pt-8 text-center"><h1 className="text-6xl">{day.name} done</h1><Barbell done={before + 1} goal={goal} />
    <p className="text-lg"><span className="num text-4xl">{Math.round(result.volume).toLocaleString("en-IN")} kg</span><span className="block text-dim">lifted in total</span></p>
    {result.records.length > 0 && <section className="rounded-2xl bg-yellow p-5 text-left text-ink"><h2>New personal records</h2><ul className="mt-2">{result.records.map((r) => <li key={r.ex} className="flex justify-between py-1 font-medium"><span>{EXERCISE.get(r.ex)?.name}</span><span className="tabular-nums">{r.was} → {r.kg} kg</span></li>)}</ul></section>}
    <BodyMap className="mx-auto w-full max-w-64" sets={(w?.rows ?? []).reduce<Partial<Record<Muscle, number>>>((n, r, i) => { const k = EXERCISE.get(day.moves[i]!.ex)!.muscle, c = r.filter((s) => s.done).length; return c ? { ...n, [k]: (n[k] ?? 0) + c * 3 } : n; }, {})} />
    <Share title={day.name} kg={Math.round(result.volume)} sets={w?.rows.flat().filter((s) => s.done).length ?? 0} records={result.records.map((r) => `${EXERCISE.get(r.ex)?.name} ${r.kg} kg`)} />
    <Link href="/m" className="btn w-full">Back to home</Link></div>;
  if (!w) return <div className="h-96 animate-pulse rounded-2xl bg-rubber" role="status" aria-label="Loading" />;
  const edit = (i: number, j: number, p: Partial<SetRow>) => setW({ ...w, rows: w.rows.map((r, a) => (a === i ? r.map((s, b) => (b === j ? { ...s, ...p } : s)) : r)) });
  const done = w.rows.flat().filter((s) => s.done).length, all = w.rows.flat().length;
  const tick = (i: number, j: number) => {
    const s = w.rows[i]![j]!;
    if (!s.done && !(Number.isInteger(+s.reps) && +s.reps >= 1 && +s.reps <= 500 && +(s.weight || 0) >= 0 && +(s.weight || 0) <= 1000)) return setError("Check the weight and reps for that set.");
    setError(""); edit(i, j, { done: !s.done });
    const secs = day.moves[i]!.rest;
    if (!s.done && secs && done + 1 < all) setRest({ until: Date.now() + secs * 1000, total: secs });
  };
  const finish = () => start(async () => {
    const sets = w.rows.flatMap((r, i) => r.filter((s) => s.done).map((s) => ({ ex: day.moves[i]!.ex, weight: +(s.weight || 0), reps: +s.reps })));
    try {
      const r = await finishWorkout({ id: w.id, splitId, dayIndex, durationSec: Math.min(86400, Math.round((Date.now() - w.startedAt) / 1000)), sets });
      if (r.ok) { localStorage.removeItem(key); setResult(r.data); scrollTo(0, 0); } else setError(r.error);
    } catch { setError("No connection. Your workout is safe on this phone. Try again in a moment."); }
  });
  return <><header className="sticky top-0 z-10 -mx-4 -mt-6 bg-ink px-4 pt-4 pb-3"><div className="flex items-center justify-between"><div><h1>{day.name}</h1><p className="text-sm tabular-nums text-dim">{clock(Math.max(0, Math.floor((now - w.startedAt) / 1000)))} so far, {done} of {all} sets</p></div><Link href="/m/train" className="icon-btn" aria-label="Leave workout. Your sets are kept."><X size={20} /></Link></div>
      <div className="mt-3 h-1.5 rounded-full bg-raised"><div className="h-1.5 rounded-full bg-green transition-all" style={{ width: `${(done / all) * 100}%` }} /></div></header>
    {day.moves.map((m, i) => { const e = EXERCISE.get(m.ex)!, l = last[m.ex]; return <section key={i} className="card"><h2>{e.name}</h2><p className="mt-1 text-sm text-dim">{e.cue}</p>{l && <p className="mt-1 text-sm">Last time: {l.kg} kg × {l.reps}</p>}
      <div className="mt-3 space-y-2">{w.rows[i]!.map((s, j) => <div key={j} className={`flex items-center gap-2 rounded-xl p-1.5 ${s.done ? "bg-green/20" : ""}`}><span className="num w-6 text-center text-xl">{j + 1}</span>
        <label className="flex flex-1 items-center gap-1.5 text-sm text-dim"><input aria-label={`${e.name} set ${j + 1} weight in kg`} inputMode="decimal" placeholder="0" value={s.weight} disabled={s.done} onChange={(x) => edit(i, j, { weight: x.target.value.replace(/[^\d.]/g, "") })} className="num h-12 w-full min-w-0 rounded-lg bg-ink text-center text-xl text-chalk" />kg</label>
        <label className="flex flex-1 items-center gap-1.5 text-sm text-dim"><input aria-label={`${e.name} set ${j + 1} reps`} inputMode="numeric" value={s.reps} disabled={s.done} onChange={(x) => edit(i, j, { reps: x.target.value.replace(/\D/g, "") })} className="num h-12 w-full min-w-0 rounded-lg bg-ink text-center text-xl text-chalk" />reps</label>
        <button aria-label={`${s.done ? "Undo" : "Finish"} ${e.name} set ${j + 1}`} aria-pressed={s.done} onClick={() => tick(i, j)} className={`grid size-12 shrink-0 place-items-center rounded-xl ${s.done ? "bg-green text-ink" : "bg-raised"}`}><Check size={22} /></button></div>)}</div></section>; })}
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><div className="mx-auto max-w-lg space-y-2"><p role="alert" className="text-alert empty:hidden">{error}</p>
      {rest && left > 0 ? <div className="relative overflow-hidden rounded-xl bg-raised"><div className="absolute inset-y-0 left-0 bg-blue/50" style={{ width: `${(left / rest.total) * 100}%` }} /><div className="relative flex items-center justify-between py-1 pr-1 pl-4"><p>Rest <span className="num ml-2 text-3xl">{clock(left)}</span></p><div className="flex gap-1"><button className="btn-quiet bg-ink" onClick={() => setRest({ until: rest.until + 15000, total: rest.total + 15 })}>+15 s</button><button className="btn-quiet bg-ink" onClick={() => setRest(null)}>Skip</button></div></div></div>
        : <button className="btn w-full" disabled={busy || !done} onClick={finish}>{busy ? "Saving..." : done === all ? "Finish workout" : `Finish early (${done} of ${all} sets)`}</button>}</div></div></>;
}

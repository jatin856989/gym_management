import { Pencil, Play } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXERCISE } from "../../../data/exercises";
import { day } from "../../../lib/format";
import * as fit from "../../../server/fitness";
import { asGym } from "../../../server/session";
export default async function Train() {
  const d = await asGym("self.use", async (tx, s) => {
    const m = await fit.me(tx, s.userId);
    return { split: await fit.activeSplit(tx, m.id), sum: await fit.trainingSummary(tx, m),
      best: (await tx.query("SELECT exercise, max(weight_kg)::float8 AS kg FROM workout_sets WHERE member_id=$1 AND weight_kg > 0 GROUP BY 1 ORDER BY 2 DESC LIMIT 6", [m.id])).rows as { exercise: string; kg: number }[],
      recent: (await tx.query("SELECT id, title, trained_on, volume_kg::float8 AS kg, duration_sec FROM workouts WHERE member_id=$1 ORDER BY created_at DESC LIMIT 8", [m.id])).rows as { id: string; title: string; trained_on: string; kg: number; duration_sec: number }[] };
  });
  if (!d.split) redirect("/m/train/library");
  const next = fit.nextDay(d.split, d.sum.last), top = Math.max(1, ...d.recent.map((r) => r.kg));
  return <><header><h1>{d.split.name}</h1><div className="mt-4 grid grid-cols-2 gap-3"><Link href="/m/train/edit" className="btn-quiet"><Pencil size={18} aria-hidden />Customise</Link><Link href="/m/train/library" className="btn-quiet">Change split</Link></div></header>
    <ul className="space-y-3">{d.split.days.map((x, i) => <li key={i} className={`card ${i === next ? "outline-2 outline-yellow" : ""}`}><div className="flex items-center justify-between gap-3"><div><h2>{x.name}</h2><p className="text-sm text-dim">{i === next ? "Up next. " : ""}{x.moves.length} exercises, {x.moves.reduce((n, m) => n + m.sets, 0)} sets</p></div>
      <Link href={`/m/train/live?day=${i}`} aria-label={`Start ${x.name}`} className="grid size-12 place-items-center rounded-full bg-yellow text-ink"><Play size={20} fill="currentColor" aria-hidden /></Link></div>
      <ul className="mt-3 space-y-1.5 text-sm">{x.moves.map((m, j) => <li key={j} className="flex justify-between gap-3"><span>{EXERCISE.get(m.ex)?.name}</span><span className="tabular-nums text-dim">{m.sets} × {m.reps}</span></li>)}</ul></li>)}</ul>
    <section><h2 className="mb-3">Your best lifts</h2>{d.best.length ? <dl className="grid grid-cols-2 gap-3">{d.best.map((b) => <div key={b.exercise} className="card flex flex-col-reverse"><dt className="text-sm text-dim">{EXERCISE.get(b.exercise)?.name}</dt><dd className="num text-3xl">{b.kg} kg</dd></div>)}</dl> : <p className="card text-dim">Finish a workout with weights and your best lifts show up here.</p>}</section>
    {d.recent.length > 0 && <section><h2 className="mb-3">Recent workouts</h2><ul className="card space-y-4">{d.recent.map((r) => <li key={r.id}><div className="flex justify-between"><span className="font-medium">{r.title}</span><span className="text-sm text-dim">{day(r.trained_on)}</span></div><div className="mt-1.5 h-2 rounded-full bg-raised"><div className="h-2 rounded-full bg-blue" style={{ width: `${(r.kg / top) * 100}%` }} /></div><p className="mt-1 text-sm text-dim">{Math.round(r.kg).toLocaleString("en-IN")} kg lifted in {Math.round(r.duration_sec / 60)} min</p></li>)}</ul></section>}</>;
}

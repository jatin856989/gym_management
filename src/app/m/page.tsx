import { Flame, Play, QrCode } from "lucide-react";
import Link from "next/link";
import { EXERCISE, SPLITS } from "../../data/exercises";
import { totals } from "../../data/foods";
import { board, weekMuscles } from "../../server/engage";
import { cached } from "../../lib/redis";
import { offFlags } from "../../server/flags";
import * as fit from "../../server/fitness";
import { asGym } from "../../server/session";
import { BodyMap } from "../../ui/body-map";
import { Barbell } from "../../ui/barbell";
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
export default async function Home() {
  const d = await asGym("self.use", async (tx, s) => {
    const m = await fit.me(tx, s.userId);
    return { m, muscles: await weekMuscles(tx, m), board: await board(tx, m), split: await fit.activeSplit(tx, m.id), sum: await fit.trainingSummary(tx, m), crowd: await cached(`crowd:${s.gymId}`, 60, () => fit.crowd(tx, s.gymId)), off: await offFlags(tx), food: await fit.nutrition(tx, m) };
  });
  const goal = SPLITS.find((s) => s.key === d.split?.source_key)?.perWeek ?? d.split?.days.length ?? 3;
  const i = d.split ? fit.nextDay(d.split, d.sum.last) : 0, next = d.split?.days[i];
  const eaten = totals(d.food.log), max = Math.max(1, ...d.crowd.hours.map((h) => Math.max(h.usual, h.today)));
  const left = goal - d.sum.week.n;
  return <><Link href="/m/scan" className="btn fixed right-4 bottom-22 z-20 shadow-lg shadow-black/50"><QrCode size={20} aria-hidden />Check in</Link><header className="flex items-center justify-between"><h1>Hi {d.m.name.split(" ")[0]}</h1>
      <p className="flex items-center gap-1.5 text-sm font-medium"><Flame size={20} className="text-red" aria-hidden /><span><span className="num text-xl">{d.sum.streak}</span> week streak</span></p></header>
    <section className="card"><Barbell done={d.sum.week.n} goal={goal} />
      <p className="mt-2 text-center">{left > 0 ? <><b>{d.sum.week.n} of {goal}</b> workouts this week. {left === 1 ? "One more loads the bar." : `${left} plates to go.`}</> : <b>Bar loaded. You hit your week.</b>}</p></section>
    {next ? <section className="rounded-2xl bg-red p-5 text-white"><p className="font-medium">Up next in {d.split!.name}</p><h2 className="mt-1 text-5xl">{next.name}</h2>
        <p className="mt-2">{next.moves.slice(0, 3).map((x) => EXERCISE.get(x.ex)?.name).join(", ")}{next.moves.length > 3 && ` and ${next.moves.length - 3} more`}</p>
        <Link href={`/m/train/live?day=${i}`} className="btn mt-5 w-full"><Play size={20} fill="currentColor" aria-hidden />Start workout</Link></section>
      : <section className="rounded-2xl bg-red p-5 text-white"><h2 className="text-4xl">Pick your split</h2><p className="mt-2">Seven ready-made routines, from your first week to heavy strength work. Change anything you like.</p><Link href="/m/train/library" className="btn mt-5 w-full">See workout splits</Link></section>}
    <Link href="/m/progress" className="card flex items-center gap-4"><BodyMap sets={d.muscles} className="w-32 shrink-0" /><div><h2>Your progress</h2><p className="mt-1 text-dim">{Object.keys(d.muscles).length ? `${Object.keys(d.muscles).length} of 10 muscle groups trained in the last 7 days.` : "Train to light up the map."}</p><p className="mt-2 font-medium text-yellow">{d.board.mine ? `Number ${d.board.mine.rank} on the gym board` : "See badges and the gym board"}</p></div></Link>
    <section className="card"><div className="flex items-baseline justify-between"><h2>How busy is it?</h2><p className="text-sm text-dim">{d.crowd.inside} checked in lately</p></div>
      <div className="mt-4 flex h-24 items-end gap-1" role="img" aria-label="Usual check-ins by hour for this day of the week">{d.crowd.hours.map((h) => <div key={h.h} className={`flex-1 rounded-t ${h.h === d.crowd.hour ? "bg-yellow" : "bg-line"}`} style={{ height: `${Math.max(4, (Math.max(h.usual, h.h === d.crowd.hour ? h.today : 0) / max) * 100)}%` }} />)}</div>
      <div className="mt-1 flex justify-between text-xs text-dim"><span>{hour(5)}</span><span>{hour(11)}</span><span>{hour(17)}</span><span>{hour(22)}</span></div></section>
    {!d.off.includes("food") && <Link href="/m/eat" className="card flex items-center justify-between gap-4"><div><h2>Food today</h2><p className="mt-1 text-dim">{d.food.plan ? `${eaten.p} of ${d.food.plan.protein_g} g protein` : "Get your calorie target and an Indian meal plan"}</p></div>
      {d.food.plan && <p className="text-right"><span className="num text-3xl">{eaten.kcal}</span><span className="block text-sm text-dim">of {d.food.plan.kcal} kcal</span></p>}</Link>}</>;
}

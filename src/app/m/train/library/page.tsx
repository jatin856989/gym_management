import { SPLITS } from "../../../../data/exercises";
import { chooseSplit } from "../../../../server/member-actions";
const COLORS = ["bg-red text-white", "bg-blue text-ink", "bg-yellow text-ink", "bg-green text-ink"];
export default function Library() {
  return <><header><h1>Workout splits</h1><p className="mt-2 text-dim">Pick one to start. You get your own copy, so change exercises, sets and reps however you like.</p></header>
    <ul className="space-y-4">{SPLITS.map((s, i) => <li key={s.key} className="overflow-hidden rounded-2xl bg-rubber"><div className={`flex items-end justify-between gap-3 p-4 ${COLORS[i % 4]}`}><h2 className="text-3xl">{s.name}</h2><p className="shrink-0 text-right font-medium"><span className="num text-3xl">{s.perWeek}</span> days a week</p></div>
      <div className="space-y-3 p-4"><p>{s.about}</p><p className="text-sm text-dim">{s.level}. {s.goal}.</p><p className="text-sm text-dim">{s.days.map((d) => d.name).join(", ")}</p>
        <form action={chooseSplit}><input type="hidden" name="key" value={s.key} /><button className="btn-quiet w-full">Use this split</button></form></div></li>)}</ul></>;
}

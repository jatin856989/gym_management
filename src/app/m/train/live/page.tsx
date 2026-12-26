import { redirect } from "next/navigation";
import { SPLITS } from "../../../../data/exercises";
import * as fit from "../../../../server/fitness";
import { asGym } from "../../../../server/session";
import { Live } from "./live";
export default async function LivePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const i = Number((await searchParams).day ?? 0);
  const d = await asGym("self.use", async (tx, s) => {
    const m = await fit.me(tx, s.userId), split = await fit.activeSplit(tx, m.id), day = split?.days[i];
    if (!split || !day) return null;
    const last = (await tx.query(`SELECT DISTINCT ON (exercise) exercise, weight_kg::float8 AS kg, s.reps FROM workout_sets s JOIN workouts w ON w.id = s.workout_id WHERE s.member_id=$1 AND exercise = ANY($2) ORDER BY exercise, w.created_at DESC, weight_kg DESC`, [m.id, day.moves.map((x) => x.ex)])).rows as { exercise: string; kg: number; reps: number }[];
    return { split, day, last: Object.fromEntries(last.map((l) => [l.exercise, { kg: l.kg, reps: l.reps }])), week: (await fit.trainingSummary(tx, m)).week.n };
  });
  if (!d) redirect("/m/train");
  return <Live splitId={d.split.id} dayIndex={i} day={d.day} last={d.last} weekDone={d.week} goal={SPLITS.find((s) => s.key === d.split.source_key)?.perWeek ?? d.split.days.length} />;
}

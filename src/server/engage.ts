import { EXERCISE, type Muscle } from "../data/exercises";
import type { Tx } from "../lib/db";
import type { Me } from "./fitness";
export async function weekMuscles(tx: Tx, m: Me) {
  const rows = (await tx.query("SELECT exercise, count(*)::int AS n FROM workout_sets s JOIN workouts w ON w.id=s.workout_id WHERE s.member_id=$1 AND w.trained_on > $2::date - 7 GROUP BY 1", [m.id, m.today])).rows as { exercise: string; n: number }[];
  const out: Partial<Record<Muscle, number>> = {};
  for (const r of rows) { const k = EXERCISE.get(r.exercise)?.muscle; if (k) out[k] = (out[k] ?? 0) + r.n; }
  return out;
}
export type Badge = { name: string; how: string; have: number; need: number };
export async function badges(tx: Tx, m: Me, streak: number): Promise<Badge[]> {
  const s = (await tx.query(`SELECT (SELECT count(*)::int FROM workouts WHERE member_id=$1) AS workouts, (SELECT coalesce(sum(volume_kg),0)::float8 FROM workouts WHERE member_id=$1) AS kg,
    (SELECT coalesce(max(weight_kg),0)::float8 FROM workout_sets WHERE member_id=$1 AND exercise IN ('squat','bench','deadlift','rdl','row','ohp','front-squat','hip-thrust')) AS lift,
    (SELECT count(*)::int FROM check_ins c JOIN gyms g ON g.id=c.gym_id WHERE member_id=$1 AND extract(hour FROM checked_in_at AT TIME ZONE g.timezone) < 8) AS early`, [m.id])).rows[0];
  const b = (name: string, how: string, have: number, need: number): Badge => ({ name, how, have: Math.floor(Math.min(have, need)), need });
  return [b("First plate", "Finish your first workout", s.workouts, 1), b("Regular", "Finish 10 workouts", s.workouts, 10), b("Month strong", "Keep a 4 week streak", streak, 4), b("Early bird", "Check in before 8 am, 5 times", s.early, 5), b("Triple digits", "Lift 100 kg on a barbell exercise", s.lift, 100),
    b("Half century", "Finish 50 workouts", s.workouts, 50), b("Truckload", "Lift 1,00,000 kg in total", s.kg, 100000), b("Iron quarter", "Keep a 12 week streak", streak, 12)];
}
/** Ranked by days checked in this month, which come from the gym's own QR code. */
export async function board(tx: Tx, m: Me) {
  const rows = (await tx.query(`SELECT id, name, days, rank FROM (SELECT m.id, split_part(m.name,' ',1) || coalesce(' ' || nullif(left(split_part(m.name,' ',2),1),''),'') AS name, count(c.id)::int AS days, rank() OVER (ORDER BY count(c.id) DESC)::int AS rank
    FROM members m LEFT JOIN check_ins c ON c.member_id=m.id AND c.visit_on >= date_trunc('month',$1::date) WHERE m.deleted_at IS NULL AND m.show_on_board GROUP BY m.id) x ORDER BY rank, name`, [m.today])).rows as { id: string; name: string; days: number; rank: number }[];
  return { joined: rows.some((r) => r.id === m.id), top: rows.slice(0, 10).map((r) => ({ ...r, me: r.id === m.id })), mine: rows.find((r) => r.id === m.id) ?? null };
}

import { z } from "zod";
import { EXERCISE, SPLITS, type SplitDay } from "../data/exercises";
import { allowed, buildMeals, FOOD, MEALS, targets, type Meal, type Profile } from "../data/foods";
import type { Tx } from "../lib/db";
import { AppError } from "./errors";

const exercise = z.string().refine((k) => EXERCISE.has(k), "Unknown exercise");
const food = z.string().refine((k) => FOOD.has(k), "Unknown food");
export const daysSchema = z.array(z.object({
  name: z.string().trim().min(1, "Give each day a name").max(40),
  moves: z.array(z.object({ ex: exercise, sets: z.int().min(1).max(12), reps: z.int().min(1).max(200), rest: z.int().min(0).max(600) })).min(1, "Add at least one exercise to each day").max(20),
})).min(1).max(7);
export const workoutSchema = z.object({
  id: z.uuid(), splitId: z.uuid(), dayIndex: z.int().min(0).max(6), durationSec: z.int().min(0).max(86400),
  sets: z.array(z.object({ ex: exercise, weight: z.number().min(0).max(1000), reps: z.int().min(1).max(500) })).min(1, "Finish at least one set first").max(200),
});
export const profileSchema = z.object({
  sex: z.enum(["male", "female"]), age: z.coerce.number().int().min(18, "This calculator is for adults aged 18 and over").max(90, "Enter an age up to 90"),
  heightCm: z.coerce.number().min(120, "Enter your height in cm").max(230, "Enter your height in cm"), weightKg: z.coerce.number().min(35, "Enter your weight in kg").max(250, "Enter your weight in kg"),
  activity: z.coerce.number().min(1.2).max(1.9), goal: z.enum(["lose", "maintain", "gain"]), diet: z.enum(["jain", "veg", "egg", "nonveg"]),
});
export const mealsSchema = z.array(z.object({ name: z.enum(MEALS), items: z.array(z.object({ food, qty: z.number().min(0.5).max(10) })).max(15) })).length(4);

export type Me = { id: string; name: string; referral_code: string; today: string };
export async function me(tx: Tx, userId: string): Promise<Me> {
  const m = (await tx.query("SELECT m.id, m.name, m.referral_code, (now() AT TIME ZONE g.timezone)::date AS today FROM members m JOIN gyms g ON g.id = m.gym_id WHERE m.user_id = $1 AND m.deleted_at IS NULL", [userId])).rows[0];
  if (!m) throw new AppError("Your profile isn't linked yet. Please speak to the front desk.", 404);
  return m;
}

export type MySplit = { id: string; name: string; source_key: string | null; days: SplitDay[] };
export const activeSplit = async (tx: Tx, memberId: string): Promise<MySplit | null> =>
  (await tx.query("SELECT id, name, source_key, days FROM member_splits WHERE member_id = $1 AND is_active", [memberId])).rows[0] ?? null;

export async function chooseSplit(tx: Tx, gymId: string, memberId: string, key: string) {
  const s = SPLITS.find((x) => x.key === key);
  if (!s) throw new AppError("Split not found.", 404);
  await tx.query("SELECT 1 FROM members WHERE id = $1 FOR UPDATE", [memberId]);
  await tx.query("UPDATE member_splits SET is_active = false WHERE member_id = $1 AND is_active", [memberId]);
  // Coming back to a split keeps the member's earlier changes.
  const old = await tx.query("UPDATE member_splits SET is_active = true WHERE id = (SELECT id FROM member_splits WHERE member_id = $1 AND source_key = $2 ORDER BY created_at DESC LIMIT 1)", [memberId, key]);
  if (!old.rowCount) await tx.query("INSERT INTO member_splits (gym_id, member_id, name, source_key, days) VALUES ($1,$2,$3,$4,$5)", [gymId, memberId, s.name, key, JSON.stringify(s.days)]);
}

export async function saveSplit(tx: Tx, memberId: string, id: string, name: string, days: SplitDay[]) {
  const r = await tx.query("UPDATE member_splits SET name = $3, days = $4 WHERE id = $1 AND member_id = $2", [id, memberId, name, JSON.stringify(days)]);
  if (!r.rowCount) throw new AppError("Split not found.", 404);
}

/** Saves a workout once and reports lifts heavier than anything logged before. */
export async function finishWorkout(tx: Tx, gymId: string, m: Me, w: z.infer<typeof workoutSchema>) {
  const split = (await tx.query("SELECT days FROM member_splits WHERE id = $1 AND member_id = $2", [w.splitId, m.id])).rows[0] as { days: SplitDay[] } | undefined;
  if (!split) throw new AppError("Split not found.", 404);
  const volume = w.sets.reduce((n, s) => n + s.weight * s.reps, 0);
  const saved = await tx.query("INSERT INTO workouts (id, gym_id, member_id, split_id, day_index, title, trained_on, duration_sec, volume_kg) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING",
    [w.id, gymId, m.id, w.splitId, w.dayIndex, split.days[w.dayIndex]?.name ?? "Workout", m.today, w.durationSec, volume]);
  if (!saved.rowCount) return { records: [], volume };
  const best = new Map<string, number>();
  for (const s of w.sets) best.set(s.ex, Math.max(best.get(s.ex) ?? 0, s.weight));
  const old = new Map((await tx.query("SELECT exercise, max(weight_kg)::float8 AS kg FROM workout_sets WHERE member_id = $1 AND exercise = ANY($2) GROUP BY 1", [m.id, [...best.keys()]])).rows.map((r) => [r.exercise as string, r.kg as number]));
  const count = new Map<string, number>();
  const rows = w.sets.map((s) => { const n = (count.get(s.ex) ?? 0) + 1; count.set(s.ex, n); return { ...s, n }; });
  await tx.query("INSERT INTO workout_sets (gym_id, workout_id, member_id, exercise, set_no, weight_kg, reps) SELECT $1,$2,$3,* FROM unnest($4::text[],$5::int[],$6::numeric[],$7::int[])",
    [gymId, w.id, m.id, rows.map((r) => r.ex), rows.map((r) => r.n), rows.map((r) => r.weight), rows.map((r) => r.reps)]);
  // A first-ever lift is a starting point, not a record.
  return { volume, records: [...best].filter(([ex, kg]) => old.has(ex) && kg > old.get(ex)!).map(([ex, kg]) => ({ ex, kg, was: old.get(ex)! })) };
}

export async function trainingSummary(tx: Tx, m: Me) {
  const weeks = (await tx.query(`SELECT ((date_trunc('week', $2::date)::date - date_trunc('week', d)::date) / 7)::int AS ago, count(DISTINCT d)::int AS n
    FROM (SELECT trained_on d FROM workouts WHERE member_id = $1 UNION SELECT visit_on FROM check_ins WHERE member_id = $1) x WHERE d > $2::date - 370 GROUP BY 1`, [m.id, m.today])).rows as { ago: number; n: number }[];
  const active = new Set(weeks.filter((w) => w.n >= 2).map((w) => w.ago));
  // The current week only adds to a streak; it can't break one before it ends.
  let streak = active.has(0) ? 1 : 0;
  for (let i = 1; active.has(i); i++) streak++;
  const week = (await tx.query("SELECT count(*)::int AS n, coalesce(sum(volume_kg),0)::float8 AS kg FROM workouts WHERE member_id = $1 AND trained_on >= date_trunc('week', $2::date)::date", [m.id, m.today])).rows[0] as { n: number; kg: number };
  const last = (await tx.query("SELECT day_index, split_id FROM workouts WHERE member_id = $1 ORDER BY created_at DESC LIMIT 1", [m.id])).rows[0];
  return { streak, week, last };
}

export function nextDay(split: MySplit, last?: { day_index: number; split_id: string }) {
  return last?.split_id === split.id ? (last.day_index + 1) % split.days.length : 0;
}

/** Check-ins by hour today, next to the average of the last four same weekdays. */
export async function crowd(tx: Tx, gymId: string) {
  const rows = (await tx.query(`WITH g AS (SELECT timezone tz, (now() AT TIME ZONE timezone)::date d FROM gyms WHERE id = $1)
    SELECT extract(hour FROM checked_in_at AT TIME ZONE tz)::int AS h, count(*) FILTER (WHERE visit_on = d)::int AS today, (count(*) FILTER (WHERE visit_on < d))::float8 / 4 AS usual
    FROM check_ins, g WHERE visit_on IN (d, d-7, d-14, d-21, d-28) GROUP BY 1`, [gymId])).rows as { h: number; today: number; usual: number }[];
  const now = (await tx.query("SELECT (SELECT count(*)::int FROM check_ins WHERE checked_in_at > now() - interval '75 minutes') AS inside, extract(hour FROM now() AT TIME ZONE timezone)::int AS hour FROM gyms WHERE id = $1", [gymId])).rows[0] as { inside: number; hour: number };
  return { ...now, hours: Array.from({ length: 18 }, (_, i) => rows.find((r) => r.h === i + 5) ?? { h: i + 5, today: 0, usual: 0 }) };
}

export async function saveProfile(tx: Tx, gymId: string, memberId: string, p: Profile) {
  const t = targets(p);
  await tx.query(`INSERT INTO nutrition_plans (member_id, gym_id, profile, kcal, protein_g, carbs_g, fat_g, meals) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (member_id) DO UPDATE SET profile=$3, kcal=$4, protein_g=$5, carbs_g=$6, fat_g=$7, meals=$8, updated_at=now()`,
    [memberId, gymId, JSON.stringify(p), t.kcal, t.protein, t.carbs, t.fat, JSON.stringify(buildMeals(p.diet, t.kcal, t.protein))]);
}
export async function saveMeals(tx: Tx, memberId: string, meals: Meal[]) {
  const plan = (await tx.query("SELECT profile FROM nutrition_plans WHERE member_id = $1", [memberId])).rows[0] as { profile: Profile } | undefined;
  if (!plan) throw new AppError("Set your targets first.", 404);
  if (meals.some((m) => m.items.some((i) => !allowed(FOOD.get(i.food)!, plan.profile.diet)))) throw new AppError("That food doesn't match your diet type.");
  await tx.query("UPDATE nutrition_plans SET meals = $2, updated_at = now() WHERE member_id = $1", [memberId, JSON.stringify(meals)]);
}
export async function nutrition(tx: Tx, m: Me) {
  const plan = (await tx.query("SELECT profile, kcal, protein_g, carbs_g, fat_g, meals FROM nutrition_plans WHERE member_id = $1", [m.id])).rows[0] as { profile: Profile; kcal: number; protein_g: number; carbs_g: number; fat_g: number; meals: Meal[] } | undefined;
  const log = (await tx.query("SELECT meal, food, qty::float8 AS qty FROM food_logs WHERE member_id = $1 AND eaten_on = $2", [m.id, m.today])).rows as { meal: string; food: string; qty: number }[];
  const glasses = ((await tx.query("SELECT glasses FROM water_logs WHERE member_id = $1 AND drunk_on = $2", [m.id, m.today])).rows[0]?.glasses ?? 0) as number;
  return { plan: plan ?? null, log, glasses };
}

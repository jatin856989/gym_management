"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MEALS, FOOD } from "../data/foods";
import type { Tx } from "../lib/db";
import type { FormState } from "./actions";
import { bookClass, cancelClass } from "./attendance";
import { notifyMember } from "./notify";
import { AppError } from "./errors";
import * as fit from "./fitness";
import { asGym } from "./session";

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
async function run<T>(fn: (tx: Tx, gymId: string, m: fit.Me) => Promise<T>): Promise<Result<T>> {
  try {
    const data = await asGym("self.use", async (tx, s) => fn(tx, s.gymId, await fit.me(tx, s.userId)));
    revalidatePath("/m", "layout");
    return { ok: true, data };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.message };
    if (err instanceof z.ZodError) return { ok: false, error: err.issues[0]?.message ?? "Check what you entered." };
    throw err;
  }
}
export async function chooseSplit(form: FormData) {
  const r = await run((tx, g, m) => fit.chooseSplit(tx, g, m.id, z.string().max(40).parse(form.get("key"))));
  if (r.ok) redirect("/m/train");
}
export const saveSplit = async (id: string, name: string, days: unknown) => run((tx, _, m) => fit.saveSplit(tx, m.id, z.uuid().parse(id), z.string().trim().min(1, "Name your split").max(40).parse(name), fit.daysSchema.parse(days)));
export const finishWorkout = async (w: unknown) => run((tx, g, m) => fit.finishWorkout(tx, g, m, fit.workoutSchema.parse(w)));
export const saveMeals = async (meals: unknown) => run((tx, _, m) => fit.saveMeals(tx, m.id, fit.mealsSchema.parse(meals)));
export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const p = fit.profileSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { fields: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const r = await run((tx, g, m) => fit.saveProfile(tx, g, m.id, p.data));
  if (!r.ok) return { error: r.error };
  redirect("/m/eat");
}
export const logFood = async (meal: string, food: string, qty: number, eaten: boolean) => run(async (tx, g, m) => {
  const f = z.object({ meal: z.enum(MEALS), food: z.string().refine((k) => FOOD.has(k)), qty: z.number().min(0.5).max(10) }).parse({ meal, food, qty });
  if (eaten) await tx.query("INSERT INTO food_logs (gym_id, member_id, eaten_on, meal, food, qty) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (member_id, eaten_on, meal, food) DO UPDATE SET qty = $6", [g, m.id, m.today, f.meal, f.food, f.qty]);
  else await tx.query("DELETE FROM food_logs WHERE member_id=$1 AND eaten_on=$2 AND meal=$3 AND food=$4", [m.id, m.today, f.meal, f.food]);
});
export const setWater = async (glasses: number) => run(async (tx, g, m) => {
  await tx.query("INSERT INTO water_logs VALUES ($1,$2,$3,$4) ON CONFLICT (member_id, drunk_on) DO UPDATE SET glasses = $4", [g, m.id, m.today, z.int().min(0).max(40).parse(glasses)]);
});
export const book = async (classId: string, on: string) => run(async (tx, g, m) => { await bookClass(tx, g, z.uuid().parse(classId), m.id, z.iso.date().parse(on)); });
export const cancel = async (bookingId: string) => run(async (tx, g, m) => { const { promoted: p } = await cancelClass(tx, z.uuid().parse(bookingId), m.id); if (p) await notifyMember(tx, g, p.member_id, "class_spot", { class: (await tx.query("SELECT c.name FROM classes c JOIN class_bookings b ON b.class_id=c.id WHERE b.id=$1", [p.id])).rows[0].name }, `spot:${p.id}`); });
export const setBoard = async (on: boolean) => run(async (tx, _, m) => { await tx.query("UPDATE members SET show_on_board=$2 WHERE id=$1", [m.id, z.boolean().parse(on)]); });
export async function logWeight(_: FormState, form: FormData): Promise<FormState> {
  const kg = z.coerce.number().min(25).max(350).safeParse(form.get("kg"));
  if (!kg.success) return { fields: { kg: "Enter your weight in kg" } };
  const r = await run(async (tx, g, m) => { await tx.query("INSERT INTO body_weights VALUES ($1,$2,$3,$4) ON CONFLICT (member_id, weighed_on) DO UPDATE SET kg=$4", [g, m.id, m.today, kg.data]); });
  return r.ok ? { ok: "Saved for today." } : { error: r.error };
}
export async function addTestimonial(_: FormState, form: FormData): Promise<FormState> {
  const d = z.object({ rating: z.coerce.number().int().min(1).max(5), body: z.string().trim().min(10, "Write at least a sentence").max(400, "Keep it under 400 characters") }).safeParse(Object.fromEntries(form));
  if (!d.success) return { fields: Object.fromEntries(d.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const r = await run(async (tx, g, m) => { if ((await tx.query("SELECT 1 FROM testimonials WHERE member_id=$1 AND created_at > now() - interval '1 day'", [m.id])).rowCount) throw new AppError("You already wrote one today. Thank you!"); await tx.query("INSERT INTO testimonials (gym_id,member_id,rating,body,publish_consent) VALUES ($1,$2,$3,$4,$5)", [g, m.id, d.data.rating, d.data.body, form.get("consent") === "on"]); });
  return r.ok ? { ok: "Thank you! Your gym will read this." } : { error: r.error };
}

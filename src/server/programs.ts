"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SPLITS, type SplitDay } from "../data/exercises";
import { buildMeals, type Diet, type Meal } from "../data/foods";
import type { FormState } from "./actions";
import { AppError } from "./errors";
import { daysSchema } from "./fitness";
import { asGym } from "./session";
export type DietContent = { diet: Diet; kcal: number; protein: number; meals: Meal[] };
const bad = (e: z.ZodError): FormState => ({ fields: Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message])) });
export async function addWorkout(_: FormState, f: FormData): Promise<FormState> {
  const d = z.object({ title: z.string().trim().min(2, "Name the plan").max(40), base: z.string() }).safeParse(Object.fromEntries(f)); if (!d.success) return bad(d.error);
  const base = SPLITS.find((s) => s.key === d.data.base); if (!base) return { fields: { base: "Choose a starting point" } };
  const id = await asGym("programs.write", async (tx, s) => (await tx.query("INSERT INTO programs (gym_id,kind,title,content,created_by) VALUES ($1,'workout',$2,$3,$4) RETURNING id", [s.gymId, d.data.title, JSON.stringify(base.days), s.userId])).rows[0].id as string); redirect(`/programs/${id}`);
}
export async function addDiet(_: FormState, f: FormData): Promise<FormState> {
  const d = z.object({ title: z.string().trim().min(2, "Name the plan").max(40), diet: z.enum(["jain", "veg", "egg", "nonveg"]), kcal: z.coerce.number({ error: "Enter calories" }).int().min(1200, "Use 1,200 or more").max(4500, "Use 4,500 or less"), protein: z.coerce.number({ error: "Enter protein" }).int().min(40, "Use 40 g or more").max(250, "Use 250 g or less") }).safeParse(Object.fromEntries(f)); if (!d.success) return bad(d.error);
  const { title, ...c } = d.data; await asGym("programs.write", (tx, s) => tx.query("INSERT INTO programs (gym_id,kind,title,content,created_by) VALUES ($1,'diet',$2,$3,$4)", [s.gymId, title, JSON.stringify({ ...c, meals: buildMeals(c.diet, c.kcal, c.protein) }), s.userId]));
  revalidatePath("/programs"); return { ok: "Diet plan added." };
}
export async function saveProgram(id: string, title: string, days: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const d = z.object({ id: z.uuid(), title: z.string().trim().min(2, "Name the plan").max(40), days: daysSchema }).safeParse({ id, title, days }); if (!d.success) return { ok: false, error: d.error.issues[0]!.message };
  await asGym("programs.write", (tx) => tx.query("UPDATE programs SET title=$2, content=$3 WHERE id=$1 AND kind='workout'", [d.data.id, d.data.title, JSON.stringify(d.data.days)])); revalidatePath("/programs"); return { ok: true };
}
/** Gives the member their own copy, so later edits by either side don't affect the other. */
export async function assignProgram(_: FormState, f: FormData): Promise<FormState> {
  const d = z.object({ program: z.uuid("Choose a plan"), member: z.uuid("Choose a member") }).safeParse(Object.fromEntries(f)); if (!d.success) return bad(d.error);
  try { const name = await asGym("programs.write", async (tx, s) => {
    const p = (await tx.query("SELECT * FROM programs WHERE id=$1 AND is_active", [d.data.program])).rows[0], m = (await tx.query("SELECT id, name FROM members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [d.data.member])).rows[0]; if (!p || !m) throw new AppError("Plan or member not found.", 404);
    if (p.kind === "workout") { await tx.query("UPDATE member_splits SET is_active=false WHERE member_id=$1 AND is_active", [m.id]); await tx.query("INSERT INTO member_splits (gym_id,member_id,name,days) VALUES ($1,$2,$3,$4)", [s.gymId, m.id, p.title, JSON.stringify(p.content as SplitDay[])]); }
    else { const c = p.content as DietContent, fat = Math.round((c.kcal * 0.27) / 9); await tx.query("INSERT INTO nutrition_plans (member_id,gym_id,profile,kcal,protein_g,carbs_g,fat_g,meals) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (member_id) DO UPDATE SET profile=nutrition_plans.profile||$3, kcal=$4, protein_g=$5, carbs_g=$6, fat_g=$7, meals=$8, updated_at=now()", [m.id, s.gymId, JSON.stringify({ diet: c.diet }), c.kcal, c.protein, Math.max(0, Math.round((c.kcal - c.protein * 4 - fat * 9) / 4)), fat, JSON.stringify(c.meals)]); }
    await tx.query("INSERT INTO program_assignments VALUES ($1,$2,$3) ON CONFLICT (gym_id,member_id,program_id) DO UPDATE SET assigned_at=now()", [s.gymId, p.id, m.id]); return `${m.name} now has ${p.title}.`; }); revalidatePath("/programs"); return { ok: name }; }
  catch (e) { if (e instanceof AppError) return { error: e.message }; throw e; }
}

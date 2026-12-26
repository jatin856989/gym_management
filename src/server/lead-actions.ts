"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword } from "../lib/crypto";
import { withGym, withSystem } from "../lib/db";
import { allow } from "../lib/redis";
import type { FormState } from "./actions";
import { AppError } from "./errors";
import { bookTrial } from "./trials";
import { addLead, logCall, type Outcome } from "./leads";
import { asGym, clientIp } from "./session";
const person = z.object({ name: z.string().trim().min(2, "Enter a name").max(100), phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"), goal: z.string().trim().max(100).optional() });
const fields = (e: z.ZodError): FormState => ({ fields: Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message])) });

export async function addLeadAction(_: FormState, form: FormData): Promise<FormState> {
  const p = person.extend({ source: z.enum(["walk_in", "referral", "web", "qr", "whatsapp"]) }).safeParse(Object.fromEntries(form));
  if (!p.success) return fields(p.error);
  const r = await asGym("leads.write", (tx, s) => addLead(tx, s.gymId, p.data));
  revalidatePath("/leads");
  return { ok: r.repeat ? "They already asked before, so we moved them up today's call list." : "Added to today's call list." };
}
export async function enquireAction(_: FormState, form: FormData): Promise<FormState> {
  const p = person.extend({ gym: z.string().max(40), via: z.enum(["web", "qr"]).catch("web"), ref: z.string().trim().toUpperCase().max(20).catch(""), slot: z.union([z.string().regex(/^[0-9a-f-]{36}\|\d{4}-\d\d-\d\d$/), z.literal("")]).catch("") }).safeParse(Object.fromEntries(form));
  if (!p.success) return fields(p.error);
  if (!(await allow(`enquiry:${await clientIp()}`, 20, 3600))) return { error: "Too many requests. Please call the gym instead." };
  const gym = (await withSystem((tx) => tx.query("SELECT id FROM gyms WHERE slug = $1 AND is_active", [p.data.gym]))).rows[0];
  if (!gym) return { error: "This gym isn't available." };
  try {
    await withGym(gym.id, async (tx) => { const l = await addLead(tx, gym.id, { ...p.data, source: p.data.ref ? "referral" : p.data.via }); const [slot, on] = p.data.slot.split("|"); if (slot && on) await bookTrial(tx, gym.id, l.id, slot, on); });
  } catch (e) { if (e instanceof AppError) return { fields: { slot: e.message } }; throw e; }
  return { ok: p.data.slot ? "Your free trial is booked. See you at the gym!" : "Thank you! The gym will call you soon." };
}
export async function logCallAction(id: string, outcome: Outcome) {
  try { await asGym("leads.write", (tx, s) => logCall(tx, s.gymId, z.uuid().parse(id), z.enum(["interested", "no_answer", "call_later", "not_interested"]).parse(outcome), s.userId)); }
  catch (e) { if (e instanceof AppError) return e.message; throw e; }
  revalidatePath("/leads");
  return null;
}
/** Turns an enquiry into a member and opens the profile, ready to sell a plan. */
export async function convertLead(form: FormData) {
  const id = z.uuid().parse(form.get("id"));
  const member = await asGym("members.write", async (tx, s) => {
    const l = (await tx.query("SELECT * FROM enquiries WHERE id = $1 FOR UPDATE", [id])).rows[0];
    if (!l) throw new AppError("Enquiry not found.", 404);
    if (l.member_id) return l.member_id as string;
    await tx.query("INSERT INTO members (gym_id, name, phone, referral_code, referred_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (gym_id, phone) WHERE deleted_at IS NULL DO NOTHING", [s.gymId, l.name, l.phone, randomBytes(5).toString("hex").toUpperCase(), l.referred_by]);
    const m = (await tx.query("SELECT id FROM members WHERE phone = $1 AND deleted_at IS NULL", [l.phone])).rows[0].id as string;
    await tx.query("UPDATE enquiries SET status='won', member_id=$2, next_follow_up_on=NULL WHERE id=$1", [id, m]);
    return m;
  });
  redirect(`/members/${member}`);
}
/** Creates the member's app login. The password is shown once and only its hash is stored. */
export async function createLoginAction(_: FormState, form: FormData): Promise<FormState> {
  const id = z.uuid().parse(form.get("memberId")), password = randomBytes(6).toString("hex"), hash = await hashPassword(password);
  try {
    const phone = await asGym("members.write", async (tx, s) => {
      const m = (await tx.query("SELECT name, phone, user_id FROM members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [id])).rows[0];
      if (!m) throw new AppError("Member not found.", 404);
      if (m.user_id) await tx.query("UPDATE users SET password_hash=$2, must_change_password=true WHERE id=$1 AND role='member'", [m.user_id, hash]);
      else {
        const u = await tx.query("INSERT INTO users (gym_id, role, name, login, password_hash, must_change_password) VALUES ($1,'member',$2,$3,$4,true) ON CONFLICT DO NOTHING RETURNING id", [s.gymId, m.name, m.phone, hash]);
        if (!u.rowCount) throw new AppError("Another login already uses this number.", 409);
        await tx.query("UPDATE members SET user_id=$2 WHERE id=$1", [id, u.rows[0].id]);
      }
      return m.phone as string;
    });
    return { ok: `Give this to the member now, it won't be shown again. Mobile: ${phone}, password: ${password}` };
  } catch (e) { if (e instanceof AppError) return { error: e.message }; throw e; }
}

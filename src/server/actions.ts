"use server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { login, loginWithOtp, logout, requestOtpLogin } from "./auth";
import { checkIn } from "./attendance";
import { recordPayment, sellPlan } from "./billing";
import { notifyMember, sendReceipt } from "./notify";
import { AppError } from "./errors";
import { asGym, clientIp, COOKIE, cookieOptions } from "./session";

export type FormState = { error?: string; fields?: Record<string, string>; ok?: string };

/** Turns validation and known errors into inline messages. Anything else is a real fault. */
function toState(err: unknown): FormState {
  if (err instanceof z.ZodError) return { fields: Object.fromEntries(err.issues.map((i) => [String(i.path[0]), i.message])) };
  if (err instanceof AppError) return err.field ? { fields: { [err.field]: err.message } } : { error: err.message };
  throw err;
}
const rupees = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter a valid amount").transform((v) => Math.round(Number(v) * 100));

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  let mfa = false;
  try {
    const f = z.object({ gym: z.string().trim().toLowerCase().min(1, "Enter your gym code"), login: z.string().trim().min(1, "Enter your login"), password: z.string().min(1, "Enter your password").max(200) }).parse(Object.fromEntries(form));
    const r = await login(f.gym === "admin" ? null : f.gym, f.login, f.password, await clientIp());
    (await cookies()).set(COOKIE, r.token, cookieOptions(r.maxAge));
    mfa = r.mfaRequired;
  } catch (err) { return toState(err); }
  redirect(mfa ? "/login/code" : "/");
}

export async function logoutAction() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await logout(token);
  jar.set(COOKIE, "", cookieOptions(0));
  redirect("/login");
}

export async function sendOtpAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const f = z.object({
      gym: z.string().trim().toLowerCase().min(1, "Enter your gym code"),
      phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"),
    }).parse(Object.fromEntries(form));
    await requestOtpLogin(f.gym, f.phone, await clientIp());
    return { ok: "If this number is registered with your gym, we sent a code on WhatsApp." };
  } catch (err) { return toState(err); }
}

export async function verifyOtpLoginAction(_: FormState, form: FormData): Promise<FormState> {
  let mfa = false;
  try {
    const f = z.object({
      gym: z.string().trim().toLowerCase().min(1, "Enter your gym code"),
      phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"),
      otp: z.string().trim().regex(/^\d{4,6}$/, "Enter the code from WhatsApp"),
    }).parse(Object.fromEntries(form));
    const r = await loginWithOtp(f.gym, f.phone, f.otp, await clientIp());
    (await cookies()).set(COOKIE, r.token, cookieOptions(r.maxAge));
    mfa = r.mfaRequired;
  } catch (err) { return toState(err); }
  redirect(mfa ? "/login/code" : "/");
}

export async function addMemberAction(_: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const f = z.object({ name: z.string().trim().min(2, "Enter the member's name").max(100), phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"), ref: z.string().trim().toUpperCase().max(20).optional() }).parse(Object.fromEntries(form));
    id = await asGym("members.write", async (tx, s) => {
      const r = await tx.query("INSERT INTO members (gym_id, name, phone, referral_code, whatsapp_opt_in) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (gym_id, phone) WHERE deleted_at IS NULL DO NOTHING RETURNING id",
        [s.gymId, f.name, f.phone, randomBytes(5).toString("hex").toUpperCase(), form.get("optIn") === "on"]);
      if (r.rowCount && f.ref) { const x = await tx.query("UPDATE members SET referred_by=(SELECT id FROM members WHERE referral_code=$2 AND id<>$1) WHERE id=$1 RETURNING referred_by", [r.rows[0].id, f.ref]); if (!x.rows[0].referred_by) throw new AppError("No member has this code.", 400, "ref"); }
      if (!r.rowCount) throw new AppError("A member already has this number.", 409, "phone");
      await notifyMember(tx, s.gymId, r.rows[0].id, "gym_welcome", {}, `welcome:${r.rows[0].id}`);
      return r.rows[0].id;
    });
  } catch (err) { return toState(err); }
  redirect(`/members/${id}`);
}

export async function sellPlanAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const f = z.object({ memberId: z.uuid(), planId: z.uuid("Choose a plan"), discountPaise: rupees }).parse({ ...Object.fromEntries(form), discountPaise: form.get("discountPaise") || "0" });
    const { invoice } = await asGym("payments.write", (tx, s) => sellPlan(tx, s.gymId, f));
    revalidatePath(`/members/${f.memberId}`);
    return { ok: `Invoice ${invoice.number} created.` };
  } catch (err) { return toState(err); }
}

export async function payAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const f = z.object({ memberId: z.uuid(), invoiceId: z.uuid(), idempotencyKey: z.uuid(), amountPaise: rupees, method: z.enum(["upi", "cash", "card", "bank_transfer"]) }).parse(Object.fromEntries(form));
    await asGym("payments.write", async (tx, s) => { const r = await recordPayment(tx, s.gymId, { ...f, recordedBy: s.userId }); if (!r.duplicate) await sendReceipt(tx, s.gymId, r.payment); });
    revalidatePath(`/members/${f.memberId}`);
    return { ok: "Payment recorded." };
  } catch (err) { return toState(err); }
}

export async function deskCheckInAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const memberId = z.uuid().parse(form.get("memberId"));
    const r = await asGym("checkin.write", (tx, s) => checkIn(tx, s.gymId, memberId));
    revalidatePath(`/members/${memberId}`);
    return { ok: r.alreadyCheckedIn ? "Already checked in today." : "Checked in." };
  } catch (err) { return toState(err); }
}

export async function qrCheckInAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const code = z.string().max(60).parse(form.get("code"));
    const r = await asGym("self.use", async (tx, s) => {
      const m = (await tx.query("SELECT id FROM members WHERE user_id = $1 AND deleted_at IS NULL", [s.userId])).rows[0];
      if (!m) throw new AppError("Member profile not found.", 404);
      return checkIn(tx, s.gymId, m.id, code);
    });
    return { ok: r.alreadyCheckedIn ? "You're already checked in today." : "You're checked in. Have a good workout!" };
  } catch (err) { return toState(err); }
}

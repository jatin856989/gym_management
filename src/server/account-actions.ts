"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { decrypt, encrypt, hashPassword, hashToken, verifyPassword } from "../lib/crypto";
import { withSystem } from "../lib/db";
import { allow } from "../lib/redis";
import { checkTotp, newTotpSecret } from "../lib/totp";
import type { FormState } from "./actions";
import { COOKIE, currentSession } from "./session";
const token = async () => hashToken((await cookies()).get(COOKIE)?.value ?? "");
const digits = (f: FormData) => String(f.get("code") ?? "").replace(/\s/g, "");
export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  const s = await currentSession(); if (!s) redirect("/login");
  const now = String(f.get("current") ?? ""), next = String(f.get("next") ?? "");
  if (next.length < 8 || next.length > 200) return { fields: { next: "Use at least 8 characters" } };
  if (next === now) return { fields: { next: "Choose a different password" } };
  if (!(await allow(`password:${s.userId}`, 8, 900))) return { error: "Too many attempts. Try again in 15 minutes." };
  const u = (await withSystem((tx) => tx.query("SELECT password_hash FROM users WHERE id=$1", [s.userId]))).rows[0];
  if (!(await verifyPassword(u.password_hash, now))) return { fields: { current: "That isn't your current password" } };
  const hash = await hashPassword(next), keep = await token();
  await withSystem(async (tx) => { await tx.query("UPDATE users SET password_hash=$2, must_change_password=false WHERE id=$1", [s.userId, hash]); await tx.query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2", [s.userId, keep]); });
  if (s.mustChangePassword) redirect("/");
  return { ok: "Password changed. Your other devices are logged out." };
}
export async function startTwoStep() { const s = await currentSession(); if (!s) redirect("/login"); await withSystem((tx) => tx.query("UPDATE users SET totp_secret_enc=$2 WHERE id=$1 AND NOT totp_enabled", [s.userId, encrypt(newTotpSecret())])); revalidatePath("/account"); }
export async function confirmTwoStep(_: FormState, f: FormData): Promise<FormState> {
  const s = await currentSession(); if (!s) redirect("/login");
  if (!(await allow(`totp:${s.userId}`, 6, 300))) return { error: "Too many attempts. Wait 5 minutes." };
  const u = (await withSystem((tx) => tx.query("SELECT totp_secret_enc FROM users WHERE id=$1", [s.userId]))).rows[0];
  if (!u.totp_secret_enc || !checkTotp(decrypt(u.totp_secret_enc), digits(f))) return { fields: { code: "That code doesn't match. Try the newest one." } };
  await withSystem((tx) => tx.query("UPDATE users SET totp_enabled=true WHERE id=$1", [s.userId])); revalidatePath("/account"); return { ok: "Two-step login is on." };
}
export async function stopTwoStep(_: FormState, f: FormData): Promise<FormState> {
  const s = await currentSession(); if (!s) redirect("/login");
  if (!(await allow(`password:${s.userId}`, 8, 900))) return { error: "Too many attempts. Try again in 15 minutes." };
  const u = (await withSystem((tx) => tx.query("SELECT password_hash FROM users WHERE id=$1", [s.userId]))).rows[0];
  if (!(await verifyPassword(u.password_hash, String(f.get("password") ?? "")))) return { fields: { password: "Wrong password" } };
  await withSystem((tx) => tx.query("UPDATE users SET totp_enabled=false, totp_secret_enc=NULL WHERE id=$1", [s.userId])); revalidatePath("/account"); return { ok: "Two-step login is off." };
}
/** Second step of login. Until it passes, the session can't open anything. */
export async function verifyLoginCode(_: FormState, f: FormData): Promise<FormState> {
  const t = await token(), r = (await withSystem((tx) => tx.query("SELECT u.id, u.totp_secret_enc FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.mfa_pending AND s.expires_at>now()", [t]))).rows[0];
  if (!r) redirect("/login");
  if (!(await allow(`totp:${r.id}`, 6, 300))) return { error: "Too many attempts. Wait 5 minutes." };
  if (!checkTotp(decrypt(r.totp_secret_enc), digits(f))) return { fields: { code: "That code doesn't match. Try the newest one." } };
  await withSystem((tx) => tx.query("UPDATE sessions SET mfa_pending=false, expires_at=now()+interval '30 days' WHERE token_hash=$1", [t])); redirect("/");
}

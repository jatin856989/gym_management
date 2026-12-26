import { hashPassword, hashToken, newToken, verifyPassword } from "../lib/crypto";
import { withSystem } from "../lib/db";
import { allow } from "../lib/redis";
import { AppError } from "./errors";
import { sendWhatsAppOtp, verifyWhatsAppOtp } from "./openwa";

export type Role = "admin" | "owner" | "manager" | "front_desk" | "sales" | "trainer" | "member";
export type Session = { userId: string; gymId: string | null; role: Role; name: string; mustChangePassword: boolean };

const PERMISSIONS = {
  "admin.gyms": ["admin"],
  "settings.write": ["owner"],
  "staff.write": ["owner"],
  "reports.read": ["owner", "manager"],
  "payments.void": ["owner", "manager"],
  "payments.write": ["owner", "manager", "front_desk"],
  "members.write": ["owner", "manager", "front_desk"],
  "members.read": ["owner", "manager", "front_desk", "sales", "trainer"],
  "leads.write": ["owner", "manager", "front_desk", "sales"],
  "checkin.write": ["owner", "manager", "front_desk"],
  "classes.write": ["owner", "manager", "trainer"],
  "programs.write": ["owner", "manager", "trainer"],
  "self.use": ["member"],
} satisfies Record<string, Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, p: Permission) => (PERMISSIONS[p] as Role[]).includes(role);

export function requirePermission(s: Session | null, p: Permission): Session {
  if (!s) throw new AppError("Please log in.", 401);
  if (!can(s.role, p)) throw new AppError("You don't have access to this.", 403);
  return s;
}

const SESSION_DAYS = 30;
let dummyHash: Promise<string> | undefined;

/** gymSlug is null for the platform admin login. */
export async function login(gymSlug: string | null, loginName: string, password: string, ip: string) {
  const who = `${gymSlug ?? "admin"}:${loginName.toLowerCase()}`;
  const allowed = await Promise.all([allow(`login:ip:${ip}`, 30, 900), allow(`login:user:${who}`, 8, 900)]);
  if (allowed.includes(false)) throw new AppError("Too many attempts. Try again in 15 minutes.", 429);

  const user = await withSystem(async (tx) => (await tx.query(
    `SELECT u.id, u.password_hash, u.totp_enabled FROM users u LEFT JOIN gyms g ON g.id = u.gym_id
     WHERE lower(u.login) = lower($1) AND u.is_active
       AND (($2::text IS NULL AND u.gym_id IS NULL) OR (g.slug = $2 AND g.is_active))`, [loginName, gymSlug])).rows[0]);
  // Always verify a hash, so response time does not reveal which logins exist.
  const ok = await verifyPassword(user?.password_hash ?? await (dummyHash ??= hashPassword("unused")), password);
  if (!user || !ok) throw new AppError("Wrong login or password.", 401);

  const token = newToken();
  await withSystem((tx) => tx.query(
    "INSERT INTO sessions (token_hash, user_id, mfa_pending, expires_at) VALUES ($1,$2,$3, now() + CASE WHEN $3 THEN interval '10 minutes' ELSE make_interval(days => $4) END)",
    [hashToken(token), user.id, user.totp_enabled, SESSION_DAYS]));
  return { token, mfaRequired: user.totp_enabled as boolean, maxAge: SESSION_DAYS * 86400 };
}

/** Returns null until the second factor is complete. */
export async function getSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const r = await withSystem(async (tx) => (await tx.query(
    `SELECT u.id, u.gym_id, u.role, u.name, u.must_change_password FROM sessions s
     JOIN users u ON u.id = s.user_id LEFT JOIN gyms g ON g.id = u.gym_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT s.mfa_pending AND u.is_active AND (g.id IS NULL OR g.is_active)`,
    [hashToken(token)])).rows[0]);
  return r ? { userId: r.id, gymId: r.gym_id, role: r.role, name: r.name, mustChangePassword: r.must_change_password } : null;
}

export const logout = (token: string) => withSystem((tx) => tx.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]));

/** Sends a WhatsApp OTP if an active user with this mobile exists in the gym. */
export async function requestOtpLogin(gymSlug: string, phone10: string, ip: string) {
  const who = `${gymSlug}:${phone10}`;
  const allowed = await Promise.all([allow(`otp:ip:${ip}`, 15, 900), allow(`otp:user:${who}`, 5, 900)]);
  if (allowed.includes(false)) throw new AppError("Too many code requests. Try again in 15 minutes.", 429);

  const user = await withSystem(async (tx) => (await tx.query(
    `SELECT u.id FROM users u JOIN gyms g ON g.id = u.gym_id
     WHERE lower(u.login) = lower($1) AND u.is_active AND g.slug = $2 AND g.is_active`,
    [phone10, gymSlug])).rows[0]);
  if (!user) return;
  await sendWhatsAppOtp(phone10);
}

/** Verifies a WhatsApp OTP and starts a normal authenticated session. */
export async function loginWithOtp(gymSlug: string, phone10: string, otp: string, ip: string) {
  const who = `${gymSlug}:${phone10}`;
  const allowed = await Promise.all([allow(`login:ip:${ip}`, 30, 900), allow(`login:user:${who}`, 8, 900)]);
  if (allowed.includes(false)) throw new AppError("Too many attempts. Try again in 15 minutes.", 429);

  const user = await withSystem(async (tx) => (await tx.query(
    `SELECT u.id, u.totp_enabled FROM users u JOIN gyms g ON g.id = u.gym_id
     WHERE lower(u.login) = lower($1) AND u.is_active AND g.slug = $2 AND g.is_active`,
    [phone10, gymSlug])).rows[0]);
  const check = await verifyWhatsAppOtp(phone10, otp);
  if (!user || !check.ok) throw new AppError(check.status === 429 ? (check.error ?? "Too many invalid attempts.") : "Wrong or expired code.", check.status === 429 ? 429 : 401);

  const token = newToken();
  await withSystem((tx) => tx.query(
    "INSERT INTO sessions (token_hash, user_id, mfa_pending, expires_at) VALUES ($1,$2,$3, now() + CASE WHEN $3 THEN interval '10 minutes' ELSE make_interval(days => $4) END)",
    [hashToken(token), user.id, user.totp_enabled, SESSION_DAYS]));
  return { token, mfaRequired: user.totp_enabled as boolean, maxAge: SESSION_DAYS * 86400 };
}

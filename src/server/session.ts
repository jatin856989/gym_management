import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { withGym, type Tx } from "../lib/db";
import { getSession, requirePermission, type Permission, type Session } from "./auth";

const secure = process.env.NODE_ENV === "production";
export const COOKIE = secure ? "__Host-gym" : "gym";
export const cookieOptions = (maxAge: number) => ({ httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge });

export const currentSession = cache(async () => getSession((await cookies()).get(COOKIE)?.value));

export async function clientIp() {
  // The reverse proxy must overwrite X-Real-IP, so callers cannot fake it.
  return (await headers()).get("x-real-ip") ?? "unknown";
}

/** Checks login and permission, then runs fn limited to the user's gym. */
export async function asGym<T>(p: Permission, fn: (tx: Tx, s: Session & { gymId: string }) => Promise<T>): Promise<T> {
  const s = await currentSession();
  if (!s) redirect("/login");
  requirePermission(s, p);
  if (!s.gymId) redirect("/login");
  const scoped = { ...s, gymId: s.gymId };
  return withGym(s.gymId, (tx) => fn(tx, scoped));
}

import { createHmac, timingSafeEqual } from "node:crypto";

const STEP_MS = 30_000;

function sign(secret: string, gymId: string, step: number) {
  return createHmac("sha256", secret).update(`${gymId}:${step}`).digest("base64url").slice(0, 22);
}

/** Code shown as a QR at reception. It changes every 30 seconds. */
export function checkinCode(secret: string, gymId: string, now = Date.now()) {
  const step = Math.floor(now / STEP_MS);
  return { code: `${step}.${sign(secret, gymId, step)}`, expiresAt: (step + 1) * STEP_MS };
}

/** Accepts the current code and the one before it, to allow for scanning time. */
export function verifyCheckinCode(secret: string, gymId: string, code: string, now = Date.now()): boolean {
  const m = /^(\d{1,12})\.([\w-]{22})$/.exec(code);
  if (!m) return false;
  const step = Number(m[1]);
  const age = Math.floor(now / STEP_MS) - step;
  if (age !== 0 && age !== 1) return false;
  return timingSafeEqual(Buffer.from(m[2]!), Buffer.from(sign(secret, gymId, step)));
}

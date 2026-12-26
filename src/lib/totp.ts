import { createHmac, randomBytes } from "node:crypto";
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newTotpSecret = () => Array.from(randomBytes(32), (b) => A[b & 31]).join("");
/** RFC 6238 code: SHA-1, 6 digits, 30 seconds, as used by Google Authenticator. */
export function totp(secret: string, step: number): string {
  const bits = [...secret].map((c) => A.indexOf(c).toString(2).padStart(5, "0")).join(""), key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", key).update(msg).digest(), o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
export const checkTotp = (secret: string, code: string, now = Date.now()) => [0, -1, 1].some((d) => totp(secret, Math.floor(now / 30_000) + d) === code);

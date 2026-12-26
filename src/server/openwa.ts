import { call } from "./connections";
import { AppError } from "./errors";

const config = () => {
  const url = process.env.OPENWA_OTP_URL?.replace(/\/+$/, "");
  const key = process.env.OPENWA_OTP_API_KEY?.trim();
  return url && key ? { url, key } : null;
};

export const isOtpLoginEnabled = () => Boolean(config());

export async function sendWhatsAppOtp(phone10: string): Promise<void> {
  const c = config();
  if (!c) throw new AppError("WhatsApp OTP login is not enabled.", 503);
  const r = await call("OpenWA", `${c.url}/send-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": c.key },
    body: JSON.stringify({ phone: `91${phone10}` }),
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!r.ok || !j.ok) {
    throw new AppError(r.status === 429 ? (j.error ?? "Please wait before requesting another code.") : "Could not send WhatsApp code right now. Please try password login.", r.status === 429 ? 429 : 502);
  }
}

export async function verifyWhatsAppOtp(phone10: string, otp: string): Promise<{ ok: boolean; status: number; error?: string }> {
  const c = config();
  if (!c) throw new AppError("WhatsApp OTP login is not enabled.", 503);
  const r = await call("OpenWA", `${c.url}/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": c.key },
    body: JSON.stringify({ phone: `91${phone10}`, otp }),
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return { ok: Boolean(r.ok && j.ok), status: r.status, error: j.error };
}

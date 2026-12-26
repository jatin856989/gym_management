import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { decrypt } from "../../lib/crypto";
import { withSystem } from "../../lib/db";
import { changePassword, confirmTwoStep, startTwoStep, stopTwoStep } from "../../server/account-actions";
import { currentSession } from "../../server/session";
import { ActionForm } from "../form";
export default async function Account() {
  const s = await currentSession(); if (!s) redirect("/login");
  const u = (await withSystem((tx) => tx.query("SELECT login, totp_enabled, totp_secret_enc FROM users WHERE id=$1", [s.userId]))).rows[0], secret = !u.totp_enabled && u.totp_secret_enc ? decrypt(u.totp_secret_enc) : null;
  const qr = secret && (await QRCode.toDataURL(`otpauth://totp/${encodeURIComponent(`Gym Manager:${u.login}`)}?secret=${secret}&issuer=Gym%20Manager`, { margin: 1, width: 220 }));
  return <main className="mx-auto max-w-md space-y-6 px-4 py-8">{s.mustChangePassword ? <header><h1>Choose your password</h1><p className="mt-2 text-dim">You logged in with a temporary password. Set your own to continue.</p></header> : <header className="flex items-center justify-between"><h1>Login and security</h1><Link href="/" className="btn-quiet">Back</Link></header>}
    <section className="card"><h2 className="mb-3">Password</h2><ActionForm action={changePassword} submit="Change password" fields={[{ name: "current", label: "Current password", type: "password", autoComplete: "current-password" }, { name: "next", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 8 characters" }]} /></section>
    {!s.mustChangePassword && <section className="card space-y-4"><h2>Two-step login</h2>{u.totp_enabled ? <><p className="text-green">On. You need your authenticator app to log in.</p><ActionForm quiet action={stopTwoStep} submit="Turn off" fields={[{ name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} /></> : qr ? <><p>Scan this with Google Authenticator or a similar app.</p><img src={qr} alt="Setup code for your authenticator app" width={220} height={220} className="mx-auto rounded-xl" /><p className="text-sm text-dim">Can&apos;t scan? Type this key: <code className="break-all text-chalk">{secret}</code></p><ActionForm action={confirmTwoStep} submit="Turn on" fields={[{ name: "code", label: "6-digit code from the app", inputMode: "numeric", autoComplete: "one-time-code" }]} /></> : <><p className="text-dim">Ask for a code from your phone at every login, so a stolen password isn&apos;t enough.</p><form action={startTwoStep}><button className="btn w-full">Set up</button></form></>}</section>}</main>;
}

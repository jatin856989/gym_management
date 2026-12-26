"use client";
import { startTransition, useActionState, useState } from "react";
import { sendOtpAction, verifyOtpLoginAction, type FormState } from "../../../server/actions";

export function OtpLoginForm() {
  const [gym, setGym] = useState("");
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);

  const [sendState, runSend, sending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const res = await sendOtpAction(prev, fd);
    if (res.ok) setSent(true);
    return res;
  }, {});

  const [verifyState, runVerify, verifying] = useActionState<FormState, FormData>(verifyOtpLoginAction, {});

  if (!sent) {
    return (
      <form
        className="space-y-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => runSend(fd));
        }}
      >
        <label className="block text-sm font-medium">
          Gym code
          <input name="gym" className="field" autoComplete="organization" value={gym} onChange={(e) => setGym(e.target.value)} />
          {sendState.fields?.gym && <span className="mt-1 block font-normal text-alert">{sendState.fields.gym}</span>}
        </label>
        <label className="block text-sm font-medium">
          Mobile number
          <input name="phone" className="field" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {sendState.fields?.phone && <span className="mt-1 block font-normal text-alert">{sendState.fields.phone}</span>}
        </label>
        <button className="btn w-full" disabled={sending}>{sending ? "Sending..." : "Send WhatsApp code"}</button>
        <p role="status" className="text-sm text-alert empty:hidden">{sendState.error}</p>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-green">{sendState.ok}</p>
      <form
        className="space-y-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => runVerify(fd));
        }}
      >
        <input type="hidden" name="gym" value={gym} />
        <input type="hidden" name="phone" value={phone} />
        <label className="block text-sm font-medium">
          WhatsApp code
          <input name="otp" className="field" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" />
          {verifyState.fields?.otp && <span className="mt-1 block font-normal text-alert">{verifyState.fields.otp}</span>}
        </label>
        <button className="btn w-full" disabled={verifying}>{verifying ? "Checking..." : "Log in"}</button>
        <p role="status" className="text-sm text-alert empty:hidden">{verifyState.error}</p>
      </form>
      <button type="button" className="btn-quiet w-full" onClick={() => setSent(false)}>Change number or resend</button>
    </div>
  );
}

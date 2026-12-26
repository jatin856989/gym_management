import Link from "next/link";
import { loginAction } from "../../server/actions";
import { isOtpLoginEnabled } from "../../server/openwa";
import { Barbell } from "../../ui/barbell";
import { ActionForm } from "../form";
export const dynamic = "force-dynamic";
export default function Login() {
  return <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-8 px-4 py-10"><div><Barbell done={5} goal={5} /><h1 className="mt-4 text-6xl">Load the bar.</h1><p className="mt-2 text-dim">Log in with the details your gym gave you.</p></div>
    <div className="space-y-4">
      <ActionForm action={loginAction} submit="Log in" fields={[{ name: "gym", label: "Gym code", autoComplete: "organization" }, { name: "login", label: "Mobile number or username", autoComplete: "username" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} />
      {isOtpLoginEnabled() && <Link href="/login/otp" className="btn-quiet w-full">Log in with WhatsApp OTP</Link>}
    </div></main>;
}

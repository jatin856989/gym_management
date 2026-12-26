import Link from "next/link";
import { redirect } from "next/navigation";
import { isOtpLoginEnabled } from "../../../server/openwa";
import { Barbell } from "../../../ui/barbell";
import { OtpLoginForm } from "./otp-form";

export const dynamic = "force-dynamic";

export default function OtpLoginPage() {
  if (!isOtpLoginEnabled()) redirect("/login");
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-8 px-4 py-10">
      <div>
        <Barbell done={5} goal={5} />
        <h1 className="mt-4 text-5xl">WhatsApp login.</h1>
        <p className="mt-2 text-dim">Get a one-time code on your registered WhatsApp number.</p>
      </div>
      <div className="space-y-4">
        <OtpLoginForm />
        <Link href="/login" className="btn-quiet w-full">Use password instead</Link>
      </div>
    </main>
  );
}

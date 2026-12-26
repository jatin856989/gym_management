import { verifyLoginCode } from "../../../server/account-actions";
import { ActionForm } from "../../form";
export default function Code() { return <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-4"><div><h1 className="text-5xl">Enter your code</h1><p className="mt-2 text-dim">Open your authenticator app and type the 6 digits.</p></div><ActionForm action={verifyLoginCode} submit="Continue" fields={[{ name: "code", label: "6-digit code", inputMode: "numeric", autoComplete: "one-time-code" }]} /></main>; }

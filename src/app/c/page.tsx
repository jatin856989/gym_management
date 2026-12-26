import { redirect } from "next/navigation";
import { qrCheckInAction } from "../../server/actions";
import { currentSession } from "../../server/session";
import { ActionForm } from "../form";
export default async function CheckIn({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const s = await currentSession();
  if (!s) redirect("/login");
  if (s.role !== "member") redirect("/");
  return <main className="mx-auto max-w-sm px-4 pt-16"><h1 className="mb-6">Hi {s.name}</h1><ActionForm action={qrCheckInAction} hidden={{ code: String((await searchParams).code ?? "") }} submit="Check in" /></main>;
}

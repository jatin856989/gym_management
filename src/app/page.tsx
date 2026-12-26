import { redirect } from "next/navigation";
import { can } from "../server/auth";
import { currentSession } from "../server/session";
export default async function Home() {
  const s = await currentSession();
  if (s?.role === "admin") redirect("/admin");
  if (!s || !s.gymId) redirect("/login");
  redirect(s.role === "member" ? "/m" : can(s.role, "reports.read") ? "/today" : "/members");
}

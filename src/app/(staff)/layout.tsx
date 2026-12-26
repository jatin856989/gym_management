import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { withGym } from "../../lib/db";
import { can } from "../../server/auth";
import { currentSession } from "../../server/session";
import { StaffNav } from "./nav";
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const s = await currentSession();
  if (!s) redirect("/login");
  if (s.mustChangePassword) redirect("/account");
  if (s.role === "member" || !s.gymId) redirect("/");
  const gym = (await withGym(s.gymId, (tx) => tx.query("SELECT name FROM gyms"))).rows[0].name as string;
  const links = ([["/today", "Today", can(s.role, "reports.read")], ["/leads", "Leads", can(s.role, "leads.write")], ["/trials", "Trials", can(s.role, "leads.write")], ["/members", "Members", true], ["/programs", "Plans", can(s.role, "programs.write")], ["/reception", "QR", can(s.role, "checkin.write")], ["/reports", "Reports", can(s.role, "reports.read")], ["/manage", "Manage", can(s.role, "classes.write")]] as const).filter((l) => l[2]).map(([href, label]) => ({ href, label }));
  return <><StaffNav gym={gym} links={links} /><main className="px-4 pt-6 pb-28 md:ml-56 md:px-8 md:pb-10"><div className="mx-auto max-w-6xl">{children}</div></main></>;
}

import Link from "next/link";
import type { ReactNode } from "react";
import { can } from "../../../server/auth";
import { currentSession } from "../../../server/session";
export default async function ManageLayout({ children }: { children: ReactNode }) {
  const role = (await currentSession())?.role;
  const tabs = ([["/manage", "Settings", "settings.write"], ["/manage/plans", "Memberships", "settings.write"], ["/manage/classes", "Classes", "classes.write"], ["/manage/staff", "Staff", "staff.write"], ["/manage/connect", "Connections", "settings.write"], ["/manage/reviews", "Reviews", "settings.write"], ["/manage/import", "Import members", "members.write"]] as const).filter((t) => role && can(role, t[2]));
  return <><h1>Manage</h1><nav aria-label="Manage" className="my-5 flex gap-2 overflow-x-auto pb-1">{tabs.map(([h, l]) => <Link key={h} href={h} className="btn-quiet shrink-0">{l}</Link>)}</nav>{children}</>;
}

import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { withGym } from "../../lib/db";
import { offFlags } from "../../server/flags";
import { currentSession } from "../../server/session";
import { Nav } from "./nav";
export default async function MemberLayout({ children }: { children: ReactNode }) {
  const s = await currentSession();
  if (!s) redirect("/login");
  if (s.role !== "member" || !s.gymId) redirect("/");
  if (s.mustChangePassword) redirect("/account");
  const off = await withGym(s.gymId, offFlags);
  return <><main className="mx-auto max-w-lg space-y-6 px-4 pt-6 pb-28">{children}</main><Nav off={off} /></>;
}

"use client";
import { Dumbbell, LayoutDashboard, KeyRound, LogOut, PhoneCall, QrCode, CalendarCheck, ChartColumn, ClipboardList, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "../../server/actions";
const ICONS = { "/today": LayoutDashboard, "/leads": PhoneCall, "/members": Users, "/reception": QrCode, "/trials": CalendarCheck, "/reports": ChartColumn, "/manage": Settings, "/programs": ClipboardList };
export function StaffNav({ gym, links }: { gym: string; links: { href: keyof typeof ICONS; label: string }[] }) {
  const path = usePathname();
  return <aside className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-56 md:border-t-0 md:border-r md:p-4">
    <p className="num mb-8 hidden items-center gap-2 text-2xl md:flex"><Dumbbell className="text-yellow" aria-hidden />{gym}</p>
    <nav aria-label="Main"><ul className="flex overflow-x-auto md:block md:space-y-1">{links.map(({ href, label }) => { const Icon = ICONS[href], on = path.startsWith(href); return <li key={href} className="min-w-16 flex-1"><Link href={href} aria-current={on ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium md:h-12 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base ${on ? "text-yellow md:bg-yellow md:text-ink" : "text-dim"}`}><Icon size={21} aria-hidden />{label}</Link></li>; })}
      <li className="min-w-16 flex-1 md:mt-8"><Link href="/account" className="flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-dim md:h-12 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base"><KeyRound size={21} aria-hidden />Security</Link></li>
      <li className="min-w-16 flex-1"><form action={logoutAction}><button className="flex h-16 w-full flex-col items-center justify-center gap-1 text-xs font-medium text-dim md:h-12 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base"><LogOut size={21} aria-hidden /><span>Log out</span></button></form></li></ul></nav></aside>;
}

"use client";
import { CalendarDays, Dumbbell, Home, User, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
const tabs = [["/m", "Home", Home], ["/m/train", "Train", Dumbbell], ["/m/eat", "Eat", Utensils], ["/m/classes", "Classes", CalendarDays], ["/m/me", "Me", User]] as const;
export function Nav({ off }: { off: string[] }) {
  const path = usePathname();
  if (path === "/m/train/live" || path === "/m/scan") return null;
  return <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)]"><ul className="mx-auto flex max-w-lg">{tabs.filter(([h]) => !(h === "/m/eat" && off.includes("food")) && !(h === "/m/classes" && off.includes("classes"))).map(([href, label, Icon]) => {
    const on = href === "/m" ? path === "/m" : path.startsWith(href);
    return <li key={href} className="flex-1"><Link href={href} aria-current={on ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? "text-yellow" : "text-dim"}`}><Icon size={22} aria-hidden />{label}</Link></li>;
  })}</ul></nav>;
}

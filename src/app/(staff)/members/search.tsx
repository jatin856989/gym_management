"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
export function Search({ initial }: { initial: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <input type="search" aria-label="Search members" placeholder="Search by name or phone" defaultValue={initial} className="field" onChange={(e) => {
    const q = e.target.value.trim();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => router.replace(q ? `/members?q=${encodeURIComponent(q)}` : "/members"), 300);
  }} />;
}

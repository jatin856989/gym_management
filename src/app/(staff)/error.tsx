"use client";
import Link from "next/link";
export default function StaffError({ reset }: { error: Error; reset: () => void }) {
  return <div className="card max-w-md space-y-4"><h1 className="text-xl font-semibold">This page couldn't be opened</h1><p className="text-dim">Something went wrong. Please try again.</p>
    <div className="flex items-center gap-4"><button className="btn" onClick={reset}>Try again</button><Link href="/">Go to your home page</Link></div></div>;
}

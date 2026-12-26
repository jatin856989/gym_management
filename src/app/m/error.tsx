"use client";
export default function MemberError({ reset }: { error: Error; reset: () => void }) { return <div className="card space-y-4"><h1>This didn&apos;t load</h1><p className="text-dim">Check your internet and try again. If it keeps happening, tell the front desk.</p><button className="btn" onClick={reset}>Try again</button></div>; }

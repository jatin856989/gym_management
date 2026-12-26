"use client";
import { Share2 } from "lucide-react";
import { useState } from "react";
export function Invite({ url, gym }: { url: string; gym: string }) {
  const [done, set] = useState(false);
  return <button className="btn mt-3 w-full" onClick={async () => { const text = `Train with me at ${gym}. Book a free trial:`; try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); set(true); } } catch { /* closed the share sheet */ } }}><Share2 size={18} aria-hidden />{done ? "Link copied" : "Invite a friend"}</button>;
}

"use client";
import { Download } from "lucide-react";
/** Makes a 1080 x 1350 Instagram post from a member's own words. */
export function Post({ gym, name, body }: { gym: string; name: string; body: string }) {
  const make = async () => {
    await document.fonts.ready; const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = 1080; c.height = 1350;
    const font = getComputedStyle(document.querySelector("h1")!).fontFamily; x.fillStyle = "#ffc31f"; x.fillRect(0, 0, 1080, 1350);
    let size = 120, lines: string[] = [];
    for (; size > 40; size -= 6) { x.font = `700 ${size}px ${font}`; lines = [""]; for (const w of body.split(/\s+/)) { const t = `${lines.at(-1)} ${w}`.trim(); if (x.measureText(t).width > 900) lines.push(w); else lines[lines.length - 1] = t; } if (lines.length * size * 1.1 < 800 && lines.every((l) => x.measureText(l).width <= 900)) break; }
    x.fillStyle = "#131416"; lines.forEach((l, i) => x.fillText(l, 90, 270 + i * size * 1.1)); x.font = `700 56px ${font}`; x.fillText(`${name}, member at ${gym}`, 90, 1130, 900);
    x.fillRect(0, 1222, 1080, 18); ["#e5392c", "#3b86ea", "#f5f2eb", "#35b06e"].forEach((k, i) => { const h = 150 - i * 22; x.fillStyle = k; x.beginPath(); x.roundRect(90 + i * 46, 1231 - h / 2, 36, h, 9); x.fill(); });
    c.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "review-post.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, "image/png");
  };
  return <button className="btn-quiet w-full" onClick={make}><Download size={18} aria-hidden />Download Instagram post</button>;
}

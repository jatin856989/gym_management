"use client";
import { Share2 } from "lucide-react";
import { useState } from "react";
/** Draws a workout card on the phone and opens the share sheet, or downloads it where sharing isn't supported. */
export function Share({ title, kg, sets, records }: { title: string; kg: number; sets: number; records: string[] }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      await document.fonts.ready;
      const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = 1080; c.height = 1350;
      const font = getComputedStyle(document.querySelector("h1")!).fontFamily, text = (t: string, y: number, size: number, color = "#f5f2eb") => { x.font = `700 ${size}px ${font}`; x.fillStyle = color; while (x.measureText(t).width > 920) { size -= 6; x.font = `700 ${size}px ${font}`; } x.fillText(t, 80, y); };
      x.fillStyle = "#131416"; x.fillRect(0, 0, 1080, 1350); x.fillStyle = "#a9adb4"; x.fillRect(0, 262, 1080, 26);
      [["#e5392c", 320], ["#3b86ea", 320], ["#ffc31f", 260], ["#35b06e", 200]].forEach(([color, h], i) => { x.fillStyle = color as string; for (const s of [1, -1]) { x.beginPath(); x.roundRect(540 + s * (170 + i * 62) - 24, 275 - +h! / 2, 48, +h!, 12); x.fill(); } });
      text(`${title} done`, 640, 170); text(`${kg.toLocaleString("en-IN")} kg`, 850, 190, "#ffc31f"); text(`lifted in ${sets} sets`, 930, 64, "#a9adb4");
      records.slice(0, 3).forEach((r, i) => text(`New record: ${r}`, 1060 + i * 80, 58));
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/png")), file = new File([blob], "workout.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== "AbortError") throw e; });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "workout.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    } finally { setBusy(false); }
  };
  return <button className="btn-quiet w-full" disabled={busy} onClick={share}><Share2 size={18} aria-hidden />Share this workout</button>;
}

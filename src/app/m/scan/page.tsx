"use client";
import jsQR from "jsqr";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { qrCheckInAction } from "../../../server/actions";
export default function Scan() {
  const video = useRef<HTMLVideoElement>(null), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [cam, setCam] = useState(""), [run, setRun] = useState(0);
  const checkIn = useCallback(async (code: string) => { const f = new FormData(); f.set("code", code); try { const r = await qrCheckInAction({}, f); setMsg({ ok: !!r.ok, text: r.ok ?? r.error ?? "That didn't work. Try again." }); if (r.ok) navigator.vibrate?.(200); } catch { setMsg({ ok: false, text: "No connection. Check your internet and scan again." }); } }, []);
  useEffect(() => {
    let live = true, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout>;
    (async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); } catch { if (live) setCam("The camera is blocked. Allow it in your browser settings, or ask the front desk to check you in."); return; }
      const v = video.current; if (!live || !v) return stream.getTracks().forEach((t) => t.stop());
      v.srcObject = stream; await v.play().catch(() => {}); const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true })!;
      const look = () => { if (!live) return; if (v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; x.drawImage(v, 0, 0, c.width, c.height); const code = /[?&]code=([\w.-]{1,60})/.exec(jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data ?? "")?.[1]; if (code) { stream!.getTracks().forEach((t) => t.stop()); void checkIn(code); return; } } timer = setTimeout(look, 200); };
      look();
    })();
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [run, checkIn]);
  return <><h1>Check in</h1>{msg ? <section className={`rounded-2xl p-6 text-center ${msg.ok ? "bg-green text-ink" : "bg-rubber"}`}><p role="status" className="num text-3xl">{msg.text}</p></section> : cam ? <p className="card">{cam}</p> : <div className="relative overflow-hidden rounded-2xl bg-rubber"><video ref={video} muted playsInline className="aspect-square w-full object-cover" /><div className="pointer-events-none absolute inset-12 rounded-2xl border-4 border-yellow" /></div>}
    {msg && !msg.ok ? <button className="btn w-full" onClick={() => { setMsg(null); setRun(run + 1); }}>Scan again</button> : msg ? <Link href="/m" className="btn w-full">Done</Link> : <p className="text-center text-dim">Point at the QR code on the reception screen.</p>}</>;
}

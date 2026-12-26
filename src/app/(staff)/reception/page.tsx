"use client";
import { useEffect, useState } from "react";
export default function Reception() {
  const [image, setImage] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, live = true;
    const load = async () => {
      let wait = 3000;
      try {
        const r = await fetch("/api/checkin-code", { signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error(String(r.status));
        const d = await r.json();
        if (live) { setImage(d.image); setError(false); }
        wait = d.msLeft + 200;
      } catch { if (live) setError(true); }
      if (live) timer = setTimeout(load, wait);
    };
    load();
    return () => { live = false; clearTimeout(timer); };
  }, []);
  return <div className="text-center"><h1 className="mb-4">Scan to check in</h1>
    <div className="mx-auto aspect-square w-full max-w-md rounded-xl bg-white p-4">{image && !error ? <img src={image} alt="Check-in QR code" width={448} height={448} className="size-full" /> : <div className="size-full animate-pulse rounded bg-rubber" />}</div>
    <p role="status" className="mt-4 min-h-6 text-dim">{error ? "Can't get a new code. Trying again..." : "The code changes every 30 seconds."}</p></div>;
}

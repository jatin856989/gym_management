"use client";
import { useEffect, useState } from "react";
/** Registers the service worker and offers a refresh when a new version is ready. */
export function PwaUpdate() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (reg.waiting) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => { if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw); });
      });
    }).catch((e) => console.error("service worker failed", e));
  }, []);
  if (!waiting) return null;
  return <button className="btn fixed inset-x-4 bottom-20 z-50" onClick={() => {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    waiting.postMessage("update");
  }}>New version available. Tap to update.</button>;
}

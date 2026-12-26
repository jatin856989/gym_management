"use client";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { removePush, savePush } from "../server/push-actions";
type State = "loading" | "unsupported" | "install" | "blocked" | "off" | "on";
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, set] = useState<State>("loading"), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { (async () => {
    const installed = matchMedia("(display-mode: standalone)").matches;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return set(/iPhone|iPad/.test(navigator.userAgent) && !installed ? "install" : "unsupported");
    if (Notification.permission === "denied") return set("blocked");
    set((await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ? "on" : "off");
  })().catch(() => set("unsupported")); }, []);
  const toggle = async () => { setBusy(true); setError(""); try {
    const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
    if (old) { await removePush(old.endpoint); await old.unsubscribe(); set("off"); }
    else if ((await Notification.requestPermission()) !== "granted") set(Notification.permission === "denied" ? "blocked" : "off");
    else { const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }); await savePush(s.toJSON()); set("on"); }
  } catch { setError("Notifications couldn't be changed. Please try again."); } finally { setBusy(false); } };
  const note = { loading: "", unsupported: "This browser doesn't support notifications.", install: "On iPhone, first tap Share, then Add to Home Screen. Open the app from there to turn these on.", blocked: "Notifications are blocked. Allow them in your browser's site settings.", off: "Get plan reminders, receipts and class updates on this phone.", on: "This phone gets your reminders and updates." }[state];
  return <section className="card"><h2 className="flex items-center gap-2"><Bell size={22} aria-hidden />Notifications</h2><p className="mt-1 min-h-6 text-dim">{note}</p>{(state === "on" || state === "off") && <button className={`${state === "on" ? "btn-quiet" : "btn"} mt-3 w-full`} disabled={busy} onClick={toggle}>{state === "on" ? "Turn off" : "Turn on notifications"}</button>}<p role="alert" className="text-alert empty:hidden">{error}</p></section>;
}

"use client";
import { useTransition } from "react";
import { setBoard } from "../../../server/member-actions";
export function BoardToggle({ joined }: { joined: boolean }) {
  const [busy, start] = useTransition();
  return <div className="mt-4"><button className={joined ? "btn-quiet w-full" : "btn w-full"} disabled={busy} onClick={() => start(async () => { await setBoard(!joined); })}>{joined ? "Leave the board" : "Join the board"}</button>{!joined && <p className="mt-2 text-sm text-dim">Other members will see your first name, initial and days checked in.</p>}</div>;
}

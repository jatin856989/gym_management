"use client";
import { useState, useTransition } from "react";
import { book, cancel } from "../../../server/member-actions";
export function BookButton({ id, on, booking, full }: { id: string; on: string; booking: string | null; full: boolean }) {
  const [busy, start] = useTransition(), [error, setError] = useState("");
  return <div className="max-w-32 text-right"><button className={booking ? "btn-quiet" : "btn"} disabled={busy} onClick={() => start(async () => { const r = booking ? await cancel(booking) : await book(id, on); setError(r.ok ? "" : r.error); })}>{busy ? "..." : booking ? "Cancel" : full ? "Waitlist" : "Book"}</button><p role="alert" className="mt-1 text-sm text-alert empty:hidden">{error}</p></div>;
}

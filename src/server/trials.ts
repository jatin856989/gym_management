import type { Tx } from "../lib/db";
import { AppError } from "./errors";
export type Slot = { id: string; on: string; label: string; free: number };
export const openSlots = async (tx: Tx): Promise<Slot[]> => (await tx.query(`SELECT s.id, d::date::text AS on, to_char(d,'FMDy FMDD Mon') || ', ' || to_char(s.starts_at,'FMHH12:MI am') AS label,
  s.capacity - (SELECT count(*) FROM trial_bookings b WHERE b.slot_id=s.id AND b.trial_on=d::date AND b.status<>'cancelled')::int AS free
  FROM gyms g, generate_series((now() AT TIME ZONE g.timezone)::date, (now() AT TIME ZONE g.timezone)::date + 6, '1 day') d JOIN trial_slots s ON s.weekday=extract(dow FROM d) AND s.is_active
  WHERE d::date + s.starts_at > now() AT TIME ZONE g.timezone ORDER BY d, s.starts_at`)).rows.filter((r) => r.free > 0);
export async function bookTrial(tx: Tx, gymId: string, enquiryId: string, slotId: string, on: string) {
  await tx.query("SELECT 1 FROM trial_slots WHERE id=$1 FOR UPDATE", [slotId]); // one booking at a time, so the limit holds
  if (!(await openSlots(tx)).some((s) => s.id === slotId && s.on === on)) throw new AppError("That time just filled up. Please choose another.", 409, "slot");
  // A new time replaces an earlier booking.
  await tx.query("UPDATE trial_bookings SET status='cancelled' WHERE enquiry_id=$1 AND status='booked'", [enquiryId]);
  await tx.query("INSERT INTO trial_bookings (gym_id, slot_id, enquiry_id, trial_on) VALUES ($1,$2,$3,$4)", [gymId, slotId, enquiryId, on]);
  await tx.query("UPDATE enquiries SET status='trial_booked', score=least(100,score+20), next_follow_up_on=$2 WHERE id=$1 AND status NOT IN ('won','lost')", [enquiryId, on]);
}
export async function markTrial(tx: Tx, id: string, showed: boolean) {
  const b = (await tx.query("UPDATE trial_bookings SET status=$2 WHERE id=$1 AND status<>'cancelled' RETURNING enquiry_id", [id, showed ? "showed" : "no_show"])).rows[0];
  if (!b) throw new AppError("Trial not found.", 404);
  await tx.query("UPDATE enquiries SET status=CASE WHEN $2 THEN 'trial_done' ELSE 'contacted' END, score=greatest(0,least(100,score+CASE WHEN $2 THEN 15 ELSE -10 END)), next_follow_up_on=(now() AT TIME ZONE 'Asia/Kolkata')::date + CASE WHEN $2 THEN 0 ELSE 1 END WHERE id=$1 AND status NOT IN ('won','lost')", [b.enquiry_id, showed]);
}

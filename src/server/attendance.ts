import type { Tx } from "../lib/db";
import { verifyCheckinCode } from "../lib/checkin-code";
import { AppError } from "./errors";

/** Pass a code for a member's own QR scan, or omit it for a front-desk check-in. */
export async function checkIn(tx: Tx, gymId: string, memberId: string, code?: string) {
  const gym = (await tx.query("SELECT checkin_secret, (now() AT TIME ZONE timezone)::date AS today FROM gyms WHERE id = $1", [gymId])).rows[0];
  if (code !== undefined && !verifyCheckinCode(gym.checkin_secret, gymId, code)) throw new AppError("This code has expired. Scan the new one.", 400);
  const active = await tx.query(
    `SELECT 1 FROM memberships s JOIN members m ON m.id = s.member_id
     WHERE m.id = $1 AND m.deleted_at IS NULL AND s.cancelled_at IS NULL AND $2::date BETWEEN s.starts_on AND s.ends_on LIMIT 1`, [memberId, gym.today]);
  if (!active.rowCount) throw new AppError("No active plan. Please speak to the front desk.", 403);
  const r = await tx.query("INSERT INTO check_ins (gym_id, member_id, method, visit_on) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
    [gymId, memberId, code === undefined ? "manual" : "qr", gym.today]);
  if (r.rowCount) await tx.query("UPDATE members SET last_visit_at = now() WHERE id = $1", [memberId]);
  return { alreadyCheckedIn: !r.rowCount };
}

/** Books a place, or joins the waitlist when the class is full. */
export async function bookClass(tx: Tx, gymId: string, classId: string, memberId: string, classOn: string) {
  // The class lock serialises bookings, so the limit cannot be exceeded.
  const cls = (await tx.query("SELECT * FROM classes WHERE id = $1 AND is_active FOR UPDATE", [classId])).rows[0];
  if (!cls) throw new AppError("Class not found.", 404);
  const ok = (await tx.query(
    `SELECT extract(dow FROM $1::date) = $2 AND ($1::date + $3::time) > (now() AT TIME ZONE timezone) AS ok FROM gyms WHERE id = $4`,
    [classOn, cls.weekday, cls.starts_at, gymId])).rows[0].ok;
  if (!ok) throw new AppError("This class can't be booked for that date.");
  const active = await tx.query(
    "SELECT 1 FROM memberships WHERE member_id = $1 AND cancelled_at IS NULL AND $2::date BETWEEN starts_on AND ends_on LIMIT 1", [memberId, classOn]);
  if (!active.rowCount) throw new AppError("Your plan isn't active on that date.", 403);
  const prior = (await tx.query("SELECT * FROM class_bookings WHERE class_id=$1 AND class_on=$2 AND member_id=$3 AND status <> 'cancelled'", [classId, classOn, memberId])).rows[0];
  if (prior) return prior;
  const { n } = (await tx.query("SELECT count(*) AS n FROM class_bookings WHERE class_id=$1 AND class_on=$2 AND status IN ('booked','attended')", [classId, classOn])).rows[0];
  return (await tx.query("INSERT INTO class_bookings (gym_id, class_id, member_id, class_on, status) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [gymId, classId, memberId, classOn, n < cls.capacity ? "booked" : "waitlisted"])).rows[0];
}

/** Cancels a booking and gives a freed place to the first person waiting. */
export async function cancelClass(tx: Tx, bookingId: string, memberId: string) {
  const b = (await tx.query("SELECT class_id, class_on FROM class_bookings WHERE id=$1 AND member_id=$2", [bookingId, memberId])).rows[0];
  if (!b) throw new AppError("Booking not found.", 404);
  await tx.query("SELECT 1 FROM classes WHERE id = $1 FOR UPDATE", [b.class_id]);
  const current = (await tx.query("SELECT status FROM class_bookings WHERE id = $1", [bookingId])).rows[0].status;
  if (current !== "booked" && current !== "waitlisted") return { promoted: null };
  await tx.query("UPDATE class_bookings SET status='cancelled' WHERE id=$1", [bookingId]);
  if (current !== "booked") return { promoted: null };
  const next = (await tx.query(
    `UPDATE class_bookings SET status='booked' WHERE id = (SELECT id FROM class_bookings
       WHERE class_id=$1 AND class_on=$2 AND status='waitlisted' ORDER BY created_at, id LIMIT 1) RETURNING id, member_id`, [b.class_id, b.class_on])).rows[0];
  return { promoted: next ?? null };
}

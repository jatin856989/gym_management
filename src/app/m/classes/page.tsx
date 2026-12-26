import * as fit from "../../../server/fitness";
import { asGym } from "../../../server/session";
import { BookButton } from "./book";
export default async function Classes() {
  const rows = await asGym("self.use", async (tx, s) => { const m = await fit.me(tx, s.userId); return (await tx.query(`SELECT c.id, c.name, c.capacity, c.duration_min, to_char(c.starts_at,'FMHH12:MI am') AS time, d::date AS on_day, to_char(d,'FMDay, FMDD Mon') AS label, u.name AS trainer, b.id AS booking, b.status,
      (SELECT count(*)::int FROM class_bookings x WHERE x.class_id=c.id AND x.class_on=d::date AND x.status IN ('booked','attended')) AS taken
      FROM generate_series($1::date, $1::date + 6, '1 day') d JOIN classes c ON c.weekday = extract(dow FROM d) AND c.is_active JOIN gyms g ON g.id=c.gym_id LEFT JOIN users u ON u.id=c.trainer_id
      LEFT JOIN class_bookings b ON b.class_id=c.id AND b.class_on=d::date AND b.member_id=$2 AND b.status<>'cancelled' WHERE d::date + c.starts_at > now() AT TIME ZONE g.timezone ORDER BY d, c.starts_at`, [m.today, m.id])).rows; });
  const days = [...new Set(rows.map((r) => r.label as string))];
  return <><h1>Classes this week</h1>{!rows.length && <p className="card text-dim">No classes are scheduled this week. Check back soon.</p>}
    {days.map((l) => <section key={l}><h2 className="mb-3">{l}</h2><ul className="space-y-3">{rows.filter((r) => r.label === l).map((r) => { const free = r.capacity - r.taken; return <li key={r.id} className="card flex items-center gap-4"><p className="num w-16 text-xl">{r.time}</p><div className="min-w-0 flex-1"><h3 className="text-xl">{r.name}</h3><p className="text-sm text-dim">{r.duration_min} min{r.trainer && ` with ${r.trainer}`}</p><p className={`text-sm ${free <= 3 ? "text-yellow" : "text-dim"}`}>{r.status === "waitlisted" ? "You're on the waitlist" : free > 0 ? `${free} places left` : "Full"}</p></div><BookButton id={r.id} on={r.on_day} booking={r.booking} full={free <= 0} /></li>; })}</ul></section>)}</>;
}

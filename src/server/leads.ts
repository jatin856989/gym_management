import type { Tx } from "../lib/db";
import { AppError } from "./errors";
export const SOURCES = { web: "Website", qr: "QR poster", referral: "Referral", walk_in: "Walk-in", whatsapp: "WhatsApp" } as const;
export type Source = keyof typeof SOURCES;
export const OUTCOMES = { interested: "Interested", no_answer: "No answer", call_later: "Call later", not_interested: "Not interested" } as const;
export type Outcome = keyof typeof OUTCOMES;
const BASE: Record<Source, number> = { referral: 65, walk_in: 60, whatsapp: 50, web: 45, qr: 40 };
const TODAY = "(SELECT (now() AT TIME ZONE timezone)::date FROM gyms WHERE id = $1)";

/** Adds an enquiry. The same phone asking again warms up the open one instead of duplicating it. */
export async function addLead(tx: Tx, gymId: string, l: { name: string; phone: string; goal?: string; source: Source; ref?: string }) {
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`${gymId}:${l.phone}`]);
  const open = await tx.query(`UPDATE enquiries SET score = least(100, score + 15), next_follow_up_on = ${TODAY} WHERE id = (SELECT id FROM enquiries WHERE gym_id = $1 AND phone = $2 AND status NOT IN ('won','lost') ORDER BY created_at DESC LIMIT 1) RETURNING id`, [gymId, l.phone]);
  if (open.rowCount) return { id: open.rows[0].id as string, repeat: true };
  const r = await tx.query(`INSERT INTO enquiries (gym_id, name, phone, goal, source, score, next_follow_up_on, referred_by) VALUES ($1,$2,$3,$4,$5,$6,${TODAY},(SELECT id FROM members WHERE gym_id=$1 AND referral_code=$7)) RETURNING id`, [gymId, l.name, l.phone, l.goal || null, l.source, BASE[l.source] + (l.goal ? 10 : 0), l.ref ?? null]);
  return { id: r.rows[0].id as string, repeat: false };
}

/** Logs a call and sets the next follow-up, so nobody has to remember it. */
export async function logCall(tx: Tx, gymId: string, id: string, outcome: Outcome, by: string) {
  const [points, days] = { interested: [15, 1], no_answer: [-5, 1], call_later: [0, 3], not_interested: [-100, null] }[outcome] as [number, number | null];
  const r = await tx.query(`UPDATE enquiries SET score = greatest(0, least(100, score + $3)), next_follow_up_on = ${TODAY} + $4::int,
    status = CASE WHEN $4::int IS NULL THEN 'lost' WHEN status = 'new' AND $5 <> 'no_answer' THEN 'contacted' ELSE status END WHERE id = $2 AND status NOT IN ('won','lost')`, [gymId, id, points, days, outcome]);
  if (!r.rowCount) throw new AppError("This enquiry is already closed.", 409);
  await tx.query("INSERT INTO call_logs (gym_id, enquiry_id, outcome, called_by) VALUES ($1,$2,$3,$4)", [gymId, id, outcome, by]);
}

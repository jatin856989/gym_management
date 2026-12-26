import { withGym } from "../../../lib/db";
import { toCsv } from "../../../lib/table";
import { can } from "../../../server/auth";
import { currentSession } from "../../../server/session";
const Q = {
  payments: ["Date,Invoice,Member,Method,Amount,Reference", "SELECT to_char(p.paid_at AT TIME ZONE g.timezone,'YYYY-MM-DD'), i.number, i.buyer->>'name', p.method, p.amount_paise/100.0::float8, p.reference FROM payments p JOIN invoices i ON i.id=p.invoice_id JOIN gyms g ON g.id=p.gym_id WHERE p.voided_at IS NULL AND (p.paid_at AT TIME ZONE g.timezone) >= $1::date AND (p.paid_at AT TIME ZONE g.timezone) < $1::date + interval '1 month' ORDER BY p.paid_at"],
  members: ["Name,Phone,Joined,Plan ends", "SELECT m.name, m.phone, m.joined_on, (SELECT max(ends_on) FROM memberships s WHERE s.member_id=m.id AND cancelled_at IS NULL) FROM members m WHERE deleted_at IS NULL AND $1::date IS NOT NULL ORDER BY m.name"],
  leads: ["Name,Phone,Goal,Source,Status,Score", "SELECT name, phone, goal, source, status, score FROM enquiries WHERE $1::date IS NOT NULL ORDER BY created_at DESC"] } as const;
export async function GET(req: Request) {
  const s = await currentSession(), u = new URL(req.url), type = u.searchParams.get("type") ?? "", month = u.searchParams.get("month") ?? "";
  if (!s?.gymId) return new Response("Please log in.", { status: 401 });
  if (!can(s.role, "reports.read")) return new Response("You don't have access to this.", { status: 403 });
  if (!Object.hasOwn(Q, type) || !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return new Response("Unknown report.", { status: 400 });
  const [head, text] = Q[type as keyof typeof Q], gymId = s.gymId;
  const rows = await withGym(gymId, async (tx) => { const r = await tx.query({ text, values: [`${month}-01`], rowMode: "array" }); await tx.query("INSERT INTO audit_logs (gym_id,user_id,action,entity) VALUES ($1,$2,'export',$3)", [gymId, s.userId, type]); return r.rows as unknown[][]; });
  return new Response(toCsv([head.split(","), ...rows]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type}-${month}.csv"`, "Cache-Control": "no-store" } });
}

"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import readXlsxFile from "read-excel-file/node";
import { z } from "zod";
import { hashPassword, newToken } from "../lib/crypto";
import { withSystem, type Tx } from "../lib/db";
import { parseCsv, parseDate } from "../lib/table";
import type { FormState } from "./actions";
import { requirePermission, type Permission } from "./auth";
import { createPaymentLink, Permanent, saveSecrets, secrets } from "./connections";
import { AppError } from "./errors";
import { asGym, currentSession } from "./session";
import { bookTrial, markTrial } from "./trials";
const phone = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"), short = (m: string) => z.string().trim().min(2, m).max(100);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time"), weekday = z.coerce.number().int().min(0).max(6), count = z.coerce.number({ error: "Enter a number" }).int("Enter a whole number").min(1, "Enter at least 1").max(500, "Enter 500 or less");
const optional = (max: number) => z.string().trim().max(max).transform((v) => v || null), password = () => randomBytes(6).toString("hex");
async function act<S extends z.ZodType>(p: Permission, schema: S, form: FormData, path: string, fn: (tx: Tx, gymId: string, d: z.infer<S>) => Promise<string>): Promise<FormState> {
  const d = schema.safeParse(Object.fromEntries(form));
  if (!d.success) return { fields: Object.fromEntries(d.error.issues.map((i) => [String(i.path[0]), i.message])) };
  try { const ok = await asGym(p, (tx, s) => fn(tx, s.gymId, d.data)); revalidatePath(path, "layout"); return { ok }; }
  catch (e) { if (e instanceof AppError) return e.field ? { fields: { [e.field]: e.message } } : { error: e.message }; throw e; }
}
export const savePlan = async (_: FormState, f: FormData) => act("settings.write", z.object({ name: short("Name the plan"), days: count.max(500), price: z.coerce.number({ error: "Enter a price" }).min(0).max(1_000_000), gst: z.coerce.number().min(0).max(28) }), f, "/manage/plans", async (tx, g, d) => { await tx.query("INSERT INTO plans (gym_id,name,duration_days,price_paise,gst_rate) VALUES ($1,$2,$3,$4,$5)", [g, d.name, d.days, Math.round(d.price * 100), d.gst]); return "Plan added."; });
export const addClass = async (_: FormState, f: FormData) => act("classes.write", z.object({ name: short("Name the class"), weekday, time, minutes: count, capacity: count, trainer: z.union([z.uuid(), z.literal("").transform(() => null)]) }), f, "/manage/classes", async (tx, g, d) => { await tx.query("INSERT INTO classes (gym_id,name,weekday,starts_at,duration_min,capacity,trainer_id) VALUES ($1,$2,$3,$4,$5,$6,$7)", [g, d.name, d.weekday, d.time, d.minutes, d.capacity, d.trainer]); return "Class added. Members can book it now."; });
export const addSlot = async (_: FormState, f: FormData) => act("leads.write", z.object({ weekday, time, capacity: count }), f, "/trials", async (tx, g, d) => { await tx.query("INSERT INTO trial_slots (gym_id,weekday,starts_at,capacity) VALUES ($1,$2,$3,$4) ON CONFLICT (gym_id,weekday,starts_at) DO UPDATE SET capacity=$4, is_active=true", [g, d.weekday, d.time, d.capacity]); return "Trial time saved."; });
export const setActive = async (_: FormState, f: FormData) => { const kind = z.enum(["plans", "classes", "trial_slots"]).parse(f.get("kind")), on = f.get("on") === "true"; return act(({ plans: "settings.write", classes: "classes.write", trial_slots: "leads.write" } as const)[kind], z.object({ id: z.uuid() }), f, "/", async (tx, _g, d) => { await tx.query(`UPDATE ${kind} SET is_active=$2 WHERE id=$1`, [d.id, on]); return on ? "Turned on." : "Turned off."; }); };
export const bookTrialAction = async (_: FormState, f: FormData) => act("leads.write", z.object({ lead: z.uuid("Choose a person"), slot: z.string().regex(/^[0-9a-f-]{36}\|\d{4}-\d\d-\d\d$/, "Choose a time") }), f, "/trials", async (tx, g, d) => { const [id, on] = d.slot.split("|") as [string, string]; await bookTrial(tx, g, d.lead, id, on); return "Trial booked."; });
export const markTrialAction = async (_: FormState, f: FormData) => act("leads.write", z.object({ id: z.uuid(), showed: z.enum(["yes", "no"]) }), f, "/trials", async (tx, _g, d) => { await markTrial(tx, d.id, d.showed === "yes"); return "Saved."; });
export const saveSettings = async (_: FormState, f: FormData) => act("settings.write", z.object({ name: short("Enter the gym's name"), phone: z.union([phone, z.literal("").transform(() => null)]), address: optional(300), timings: optional(200), upi_id: optional(80), review_url: z.union([z.url({ protocol: /^https$/, error: "Enter a full https link" }), z.literal("").transform(() => null)]),
  gstin: z.union([z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN"), z.literal("").transform(() => null)]), state_code: z.string().regex(/^\d{2}$/, "Enter the 2-digit state code"), invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/, "Use 1 to 4 letters or numbers") }), f, "/", async (tx, g, d) => {
  if (d.gstin && !d.gstin.startsWith(d.state_code)) throw new AppError("The first 2 digits of the GSTIN must match the state code.", 400, "gstin");
  await tx.query("UPDATE gyms SET name=$2,phone=$3,address=$4,timings=$5,upi_id=$6,review_url=$7,gstin=$8,state_code=$9,invoice_prefix=$10 WHERE id=$1", [g, d.name, d.phone, d.address, d.timings, d.upi_id, d.review_url, d.gstin, d.state_code, d.invoice_prefix]); return "Settings saved."; });
export async function addStaff(_: FormState, f: FormData): Promise<FormState> { const pw = password(), hash = await hashPassword(pw); return act("staff.write", z.object({ name: short("Enter a name"), phone, role: z.enum(["manager", "front_desk", "sales", "trainer"]) }), f, "/manage/staff", async (tx, g, d) => { const r = await tx.query("INSERT INTO users (gym_id,role,name,login,password_hash,must_change_password) VALUES ($1,$2,$3,$4,$5,true) ON CONFLICT DO NOTHING", [g, d.role, d.name, d.phone, hash]); if (!r.rowCount) throw new AppError("Someone already logs in with this number.", 409, "phone"); return `Give them this now, it won't be shown again. Mobile: ${d.phone}, password: ${pw}`; }); }
export async function toggleStaff(_: FormState, f: FormData): Promise<FormState> { const r = await act("staff.write", z.object({ id: z.uuid() }), f, "/manage/staff", async (tx, _g, d) => { const u = await tx.query("UPDATE users SET is_active=NOT is_active WHERE id=$1 AND role IN ('manager','front_desk','sales','trainer') RETURNING is_active", [d.id]); if (!u.rowCount) throw new AppError("Staff member not found.", 404); return u.rows[0].is_active ? "Login is on." : "Login is off."; }); return r; }

export async function importMembers(_: FormState, form: FormData): Promise<FormState> {
  const file = form.get("file"); if (!(file instanceof File) || !file.size) return { fields: { file: "Choose a file" } };
  if (file.size > 900_000) return { fields: { file: "The file must be under 900 KB. Split it into smaller files." } };
  requirePermission(await currentSession(), "members.write");
  let rows: unknown[][];
  try { const buf = Buffer.from(await file.arrayBuffer()); if (/\.xlsx$/i.test(file.name)) { const x = (await readXlsxFile(buf)) as unknown; const first = (x as { data?: unknown[][] }[])[0]; rows = Array.isArray(first) ? (x as unknown[][]) : (first?.data ?? []); } else rows = parseCsv(buf.toString("utf8")); }
  catch { return { fields: { file: "This file couldn't be read. Save it as .xlsx or .csv and try again." } }; }
  const head = (rows[0] ?? []).map((h) => String(h ?? "").trim().toLowerCase()), col = (...n: string[]) => head.findIndex((h) => n.includes(h)), c = { name: col("name"), phone: col("phone", "mobile", "mobile number"), plan: col("plan"), ends: col("ends on", "expiry", "end date") };
  if (c.name < 0 || c.phone < 0) return { fields: { file: "The first row needs the headings Name and Phone." } };
  if (rows.length > 2001) return { fields: { file: "Import up to 2,000 members at a time." } };
  return act("members.write", z.object({}), form, "/members", async (tx, g) => {
    const plans = new Map((await tx.query("SELECT id, lower(name) AS n, duration_days AS d FROM plans WHERE is_active")).rows.map((p) => [p.n as string, p as { id: string; d: number }])); let added = 0; const skipped: string[] = [];
    for (const [i, r] of rows.slice(1).entries()) { const line = i + 2, name = String(r[c.name] ?? "").trim().slice(0, 100), ph = String(r[c.phone] ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
      const planName = c.plan < 0 ? "" : String(r[c.plan] ?? "").trim().toLowerCase(), plan = plans.get(planName), ends = c.ends < 0 ? null : parseDate(r[c.ends]);
      if (name.length < 2 || !/^[6-9]\d{9}$/.test(ph)) { skipped.push(`row ${line} (name or phone)`); continue; }
      if (planName && (!plan || !ends)) { skipped.push(`row ${line} (plan or end date)`); continue; }
      const m = await tx.query("INSERT INTO members (gym_id,name,phone,referral_code) VALUES ($1,$2,$3,$4) ON CONFLICT (gym_id,phone) WHERE deleted_at IS NULL DO NOTHING RETURNING id", [g, name, ph, password().toUpperCase().slice(0, 10)]);
      if (!m.rowCount) { skipped.push(`row ${line} (already a member)`); continue; }
      if (plan && ends) await tx.query("INSERT INTO memberships (gym_id,member_id,plan_id,starts_on,ends_on) VALUES ($1,$2,$3,$4::date-($5::int-1),$4::date)", [g, m.rows[0].id, plan.id, ends, plan.d]); added++; }
    return `${added} members added.${skipped.length ? ` ${skipped.length} skipped: ${skipped.slice(0, 8).join(", ")}${skipped.length > 8 ? " and more" : ""}.` : ""}`; });
}
export async function addGym(_: FormState, f: FormData): Promise<FormState> {
  const s = requirePermission(await currentSession(), "admin.gyms");
  const d = z.object({ name: short("Enter the gym's name"), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,40}$/, "Use 3 to 40 letters, numbers or dashes").refine((v) => v !== "admin", "Choose another code"), state_code: z.string().regex(/^\d{2}$/, "Enter the 2-digit state code"), owner: short("Enter the owner's name"), phone }).safeParse(Object.fromEntries(f));
  if (!d.success) return { fields: Object.fromEntries(d.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const pw = password(), hash = await hashPassword(pw), done = await withSystem(async (tx) => { const g = await tx.query("INSERT INTO gyms (name,slug,state_code,checkin_secret) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING RETURNING id", [d.data.name, d.data.slug, d.data.state_code, newToken()]); if (!g.rowCount) return false; await tx.query("INSERT INTO users (gym_id,role,name,login,password_hash,must_change_password) VALUES ($1,'owner',$2,$3,$4,true)", [g.rows[0].id, d.data.owner, d.data.phone, hash]); await tx.query("INSERT INTO audit_logs (gym_id,user_id,action) VALUES ($1,$2,'gym.create')", [g.rows[0].id, s.userId]); return true; });
  if (!done) return { fields: { slug: "Another gym already uses this code" } };
  revalidatePath("/admin"); return { ok: `Give the owner this now, it won't be shown again. Gym code: ${d.data.slug}, mobile: ${d.data.phone}, password: ${pw}` };
}
export async function resetOwner(_: FormState, f: FormData): Promise<FormState> {
  const s = requirePermission(await currentSession(), "admin.gyms"), id = z.uuid().parse(f.get("id")), pw = password(), hash = await hashPassword(pw);
  const login = await withSystem(async (tx) => { const u = (await tx.query("UPDATE users SET password_hash=$2, must_change_password=true WHERE id=(SELECT id FROM users WHERE gym_id=$1 AND role='owner' ORDER BY created_at LIMIT 1) RETURNING id, login", [id, hash])).rows[0]; if (!u) return null; await tx.query("DELETE FROM sessions WHERE user_id=$1", [u.id]); await tx.query("INSERT INTO audit_logs (gym_id,user_id,action) VALUES ($1,$2,'owner.reset_password')", [id, s.userId]); return u.login as string; });
  return login ? { ok: `New password for ${login}: ${pw}. It won't be shown again.` } : { error: "This gym has no owner login." };
}
export const saveConnections = async (_: FormState, f: FormData) => act("settings.write", z.object({ mode: z.enum(["manual", "auto"]), phoneId: z.string().trim().regex(/^\d{0,25}$/, "This is a number from Meta"), waToken: z.string().trim().max(600), waAppSecret: z.string().trim().max(200), rzpKeyId: z.string().trim().max(100), rzpSecret: z.string().trim().max(200), rzpWebhook: z.string().trim().max(200) }), f, "/manage/connect", async (tx, g, d) => {
  const all = await saveSecrets(tx, g, { waToken: d.waToken, waAppSecret: d.waAppSecret, rzpKeyId: d.rzpKeyId, rzpSecret: d.rzpSecret, rzpWebhook: d.rzpWebhook });
  if (d.mode === "auto" && !(d.phoneId && all.waToken && all.waAppSecret)) throw new AppError("Automatic mode needs the phone number ID, access token and app secret.", 400, "mode");
  await tx.query("UPDATE gyms SET whatsapp_mode=$2, whatsapp_phone_id=$3 WHERE id=$1", [g, d.mode, d.phoneId || null]); return "Connections saved."; });
export async function razorpayLink(_: FormState, f: FormData): Promise<FormState> {
  try {
    const id = z.uuid().parse(f.get("invoiceId"));
    const i = await asGym("payments.write", async (tx, s) => { const r = (await tx.query("SELECT i.id, i.number, i.total_paise - coalesce((SELECT sum(amount_paise) FROM payments p WHERE p.invoice_id=i.id AND voided_at IS NULL),0)::bigint AS due, m.name, m.phone, i.member_id FROM invoices i JOIN members m ON m.id=i.member_id WHERE i.id=$1 AND cancelled_at IS NULL", [id])).rows[0]; if (!r || r.due <= 0) throw new AppError("Nothing is due on this invoice."); const s2 = await secrets(tx, s.gymId); if (!s2.rzpKeyId || !s2.rzpSecret) throw new AppError("Add your Razorpay keys in Manage, Connections first."); return { ...r, keys: s2, gymId: s.gymId, open: (await tx.query("SELECT short_url FROM payment_links WHERE invoice_id=$1 AND status='created' AND amount_paise=$2", [id, r.due])).rows[0]?.short_url as string | undefined }; });
    let url = i.open;
    if (!url) { const l = await createPaymentLink(i.keys, { amount: i.due, reference: `${i.number}-${randomBytes(3).toString("hex")}`, description: `Invoice ${i.number}`, name: i.name, phone: i.phone }); url = l.url; await asGym("payments.write", (tx, s) => tx.query("INSERT INTO payment_links (gym_id,invoice_id,razorpay_link_id,short_url,amount_paise) VALUES ($1,$2,$3,$4,$5)", [s.gymId, id, l.id, l.url, i.due])); }
    return { ok: `Send this link to ${i.name}: ${url}` };
  } catch (e) { if (e instanceof AppError) return { error: e.message }; if (e instanceof Permanent) return { error: `Razorpay said: ${e.message}` }; console.error("payment link failed", (e as Error).message); return { error: "Razorpay isn't answering right now. Try again in a minute." }; }
}
export async function setFlag(_: FormState, f: FormData): Promise<FormState> {
  const s = requirePermission(await currentSession(), "admin.gyms"), d = z.object({ id: z.uuid(), key: z.enum(["food", "classes", "board"]), on: z.enum(["true", "false"]) }).parse(Object.fromEntries(f));
  await withSystem(async (tx) => { await tx.query("INSERT INTO feature_flags VALUES ($1,$2,$3) ON CONFLICT (gym_id,key) DO UPDATE SET enabled=$3", [d.id, d.key, d.on === "true"]); await tx.query("INSERT INTO audit_logs (gym_id,user_id,action,entity) VALUES ($1,$2,'flag.set',$3)", [d.id, s.userId, `${d.key}=${d.on}`]); }); revalidatePath("/", "layout"); return {};
}

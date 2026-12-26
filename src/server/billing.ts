import type { Tx } from "../lib/db";
import { financialYear, invoiceNumber, splitGst } from "../lib/gst";
import { AppError } from "./errors";

/** Sells or renews a plan: creates the membership and its GST invoice together. */
export async function sellPlan(tx: Tx, gymId: string, input: { memberId: string; planId: string; startsOn?: string; discountPaise?: number; dueOn?: string }) {
  // Locking the member stops two simultaneous renewals from overlapping.
  const member = (await tx.query("SELECT * FROM members WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [input.memberId])).rows[0];
  if (!member) throw new AppError("Member not found.", 404);
  const plan = (await tx.query("SELECT * FROM plans WHERE id = $1 AND is_active", [input.planId])).rows[0];
  if (!plan) throw new AppError("Plan not found.", 404);
  const gym = (await tx.query("SELECT *, (now() AT TIME ZONE timezone)::date AS today FROM gyms WHERE id = $1", [gymId])).rows[0];

  const discount = input.discountPaise ?? 0;
  if (!Number.isSafeInteger(discount) || discount < 0 || discount > plan.price_paise) throw new AppError("Discount can't be more than the price.", 400, "discountPaise");

  // A renewal continues from the day after the current plan ends.
  const membership = (await tx.query(
    `WITH s AS (SELECT coalesce($3::date, greatest($4::date,
        (SELECT max(ends_on) + 1 FROM memberships WHERE member_id = $1 AND cancelled_at IS NULL))) AS d)
     INSERT INTO memberships (gym_id, member_id, plan_id, starts_on, ends_on)
     SELECT $5, $1, $2, d, d + ($6::int - 1) FROM s RETURNING *`,
    [member.id, plan.id, input.startsOn ?? null, gym.today, gymId, plan.duration_days])).rows[0];

  const fy = financialYear(gym.today);
  const { last_number } = (await tx.query(
    `INSERT INTO invoice_counters (gym_id, financial_year, last_number) VALUES ($1,$2,1)
     ON CONFLICT (gym_id, financial_year) DO UPDATE SET last_number = invoice_counters.last_number + 1 RETURNING last_number`, [gymId, fy])).rows[0];
  // A gym without a GSTIN is unregistered and must not charge GST.
  const rate = gym.gstin ? Number(plan.gst_rate) : 0;
  const tax = splitGst(plan.price_paise - discount, rate, gym.state_code, member.state_code ?? gym.state_code);
  const invoice = (await tx.query(
    `INSERT INTO invoices (gym_id, member_id, membership_id, number, financial_year, issued_on, due_on, description, seller, buyer,
       discount_paise, taxable_paise, gst_rate, cgst_paise, sgst_paise, igst_paise, total_paise)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [gymId, member.id, membership.id, invoiceNumber(gym.invoice_prefix, fy, last_number), fy, gym.today, input.dueOn ?? gym.today,
      `${plan.name} (${membership.starts_on} to ${membership.ends_on})`,
      { name: gym.name, address: gym.address, gstin: gym.gstin, stateCode: gym.state_code },
      { name: member.name, phone: member.phone, gstin: member.gstin, stateCode: member.state_code ?? gym.state_code },
      discount, tax.taxablePaise, rate, tax.cgstPaise, tax.sgstPaise, tax.igstPaise, tax.totalPaise])).rows[0];
  return { membership, invoice };
}

export type PaymentInput = {
  invoiceId: string; method: "upi" | "cash" | "card" | "bank_transfer" | "razorpay"; amountPaise: number;
  idempotencyKey: string; reference?: string; razorpayPaymentId?: string; recordedBy?: string;
};

/** Safe to retry: the same idempotency key returns the first payment. */
export async function recordPayment(tx: Tx, gymId: string, p: PaymentInput) {
  if (!Number.isSafeInteger(p.amountPaise) || p.amountPaise <= 0) throw new AppError("Enter an amount above zero.", 400, "amountPaise");
  // The lock also makes concurrent payments on one invoice wait for each other.
  const invoice = (await tx.query("SELECT id, total_paise, cancelled_at FROM invoices WHERE id = $1 FOR UPDATE", [p.invoiceId])).rows[0];
  if (!invoice) throw new AppError("Invoice not found.", 404);
  const prior = (await tx.query("SELECT * FROM payments WHERE gym_id = $1 AND idempotency_key = $2", [gymId, p.idempotencyKey])).rows[0];
  if (prior) {
    if (prior.invoice_id !== p.invoiceId || prior.amount_paise !== p.amountPaise) throw new AppError("This request was already used for another payment.", 409);
    return { payment: prior, duplicate: true };
  }
  // Razorpay has already taken the money, so it is always recorded, even if it overpays.
  if (p.method !== "razorpay") {
    if (invoice.cancelled_at) throw new AppError("This invoice is cancelled.", 409);
    const { paid } = (await tx.query("SELECT coalesce(sum(amount_paise),0)::bigint AS paid FROM payments WHERE invoice_id = $1 AND voided_at IS NULL", [p.invoiceId])).rows[0];
    if (paid + p.amountPaise > invoice.total_paise) throw new AppError("Amount is more than what is due.", 400, "amountPaise");
  }
  const payment = (await tx.query(
    `INSERT INTO payments (gym_id, invoice_id, method, amount_paise, reference, razorpay_payment_id, idempotency_key, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [gymId, p.invoiceId, p.method, p.amountPaise, p.reference ?? null, p.razorpayPaymentId ?? null, p.idempotencyKey, p.recordedBy ?? null])).rows[0];
  return { payment, duplicate: false };
}

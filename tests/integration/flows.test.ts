import { afterAll, beforeAll, expect, it } from "vitest";
import { hashPassword } from "../../src/lib/crypto";
import { checkinCode } from "../../src/lib/checkin-code";
import { closePools, withGym, withSystem } from "../../src/lib/db";
import { bookClass, cancelClass, checkIn } from "../../src/server/attendance";
import { can, getSession, login, loginWithOtp, logout, requestOtpLogin } from "../../src/server/auth";
import { recordPayment, sellPlan } from "../../src/server/billing";

let gym: string, plan: string, members: string[];

beforeAll(async () => {
  gym = await withSystem(async (tx) => (await tx.query(
    "INSERT INTO gyms (name, slug, state_code, checkin_secret, gstin) VALUES ('F','flow-gym','27','sec','27AAAAA0000A1Z5') RETURNING id")).rows[0].id);
  await withGym(gym, async (tx) => {
    plan = (await tx.query("INSERT INTO plans (gym_id,name,duration_days,price_paise,gst_rate) VALUES ($1,'Monthly',30,118000,18) RETURNING id", [gym])).rows[0].id;
    members = (await tx.query("INSERT INTO members (gym_id,name,phone,referral_code) SELECT $1,'M'||i,'90000'||i,'R'||i FROM generate_series(1,12) i RETURNING id", [gym])).rows.map((r) => r.id);
  });
});
afterAll(closePools);

const sell = (m: string) => withGym(gym, (tx) => sellPlan(tx, gym, { memberId: m, planId: plan }));

it("numbers simultaneous invoices without gaps or repeats", async () => {
  const sales = await Promise.all(members.slice(0, 10).map(sell));
  expect(sales.map((s) => Number(s.invoice.number.split("/")[2])).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(sales[0]!.invoice).toMatchObject({ cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, total_paise: 118000 });
});
it("starts a renewal the day after the current plan ends", async () => {
  const again = await sell(members[0]!);
  const rows = await withGym(gym, async (tx) => (await tx.query("SELECT (max(starts_on) - min(ends_on)) AS gap FROM memberships WHERE member_id=$1", [members[0]])).rows);
  expect(rows[0].gap).toBe(1);
  expect(again.membership.ends_on > again.membership.starts_on).toBe(true);
});
it("records a retried payment once and refuses overpayment", async () => {
  const { invoice } = await sell(members[1]!);
  const pay = (idempotencyKey: string, amountPaise: number) => withGym(gym, (tx) => recordPayment(tx, gym, { invoiceId: invoice.id, method: "upi", amountPaise, idempotencyKey }));
  const results = await Promise.all([1, 2, 3, 4].map(() => pay("same", 100000)));
  expect(new Set(results.map((r) => r.payment.id)).size).toBe(1);
  expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
  await expect(pay("other", 18001)).rejects.toThrow(/more than what is due/);
  await expect(pay("rest", 18000)).resolves.toMatchObject({ duplicate: false });
});
it("checks in by QR once a day, and only with an active plan", async () => {
  const { code } = checkinCode("sec", gym);
  const go = (m: string, c: string) => withGym(gym, (tx) => checkIn(tx, gym, m, c));
  expect(await go(members[2]!, code)).toEqual({ alreadyCheckedIn: false });
  expect(await go(members[2]!, code)).toEqual({ alreadyCheckedIn: true });
  await expect(go(members[2]!, "1.aaaaaaaaaaaaaaaaaaaaaa")).rejects.toThrow(/expired/);
  await expect(go(members[11]!, code)).rejects.toThrow(/No active plan/);
});
it("keeps the class limit under load and promotes from the waitlist", async () => {
  const { id, on } = await withGym(gym, async (tx) => (await tx.query(
    `INSERT INTO classes (gym_id,name,weekday,starts_at,duration_min,capacity)
     SELECT $1,'Yoga',extract(dow FROM d)::int,'07:00',60,3 FROM (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date + 2 AS d) x
     RETURNING id, (now() AT TIME ZONE 'Asia/Kolkata')::date + 2 AS on`, [gym])).rows[0]);
  const b = await Promise.all(members.slice(0, 6).map((m) => withGym(gym, (tx) => bookClass(tx, gym, id, m, on))));
  expect(b.filter((x) => x.status === "booked")).toHaveLength(3);
  const first = b.filter((x) => x.status === "waitlisted").sort((x, y) => x.created_at - y.created_at)[0];
  const out = b.find((x) => x.status === "booked");
  const res = await withGym(gym, (tx) => cancelClass(tx, out.id, out.member_id));
  expect(res.promoted.id).toBe(first.id);
});
it("logs in, ends sessions on logout and limits guessing", async () => {
  await withSystem(async (tx) => tx.query("INSERT INTO users (gym_id,role,name,login,password_hash) VALUES ($1,'owner','O','Owner',$2)", [gym, await hashPassword("pass-word-1")]));
  const { token } = await login("flow-gym", "owner", "pass-word-1", "1.1.1.1");
  expect(await getSession(token)).toMatchObject({ role: "owner", gymId: gym });
  await logout(token);
  expect(await getSession(token)).toBeNull();
  for (let i = 0; i < 7; i++) await expect(login("flow-gym", "owner", "bad", "1.1.1.1")).rejects.toMatchObject({ status: 401 });
  await expect(login("flow-gym", "owner", "pass-word-1", "1.1.1.1")).rejects.toMatchObject({ status: 429 });
  expect(can("trainer", "payments.write")).toBe(false);
  expect(can("owner", "admin.gyms")).toBe(false);
});
it("logs in via WhatsApp OTP through OpenWA-OTP and rejects bad codes", async () => {
  const { createServer } = await import("node:http");
  const codes = new Map<string, string>();
  const srv = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    res.setHeader("Content-Type", "application/json");
    if (req.headers["x-api-key"] !== "wa_live_test") { res.statusCode = 401; return res.end(JSON.stringify({ ok: false, error: "bad key" })); }
    if (req.url?.endsWith("/send-otp")) { codes.set(body.phone, "123456"); return res.end(JSON.stringify({ ok: true })); }
    if (req.url?.endsWith("/verify-otp")) {
      const ok = codes.get(body.phone) === body.otp;
      res.statusCode = ok ? 200 : 400;
      return res.end(JSON.stringify(ok ? { ok: true } : { ok: false, error: "Invalid OTP." }));
    }
    res.statusCode = 404; res.end("{}");
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const port = (srv.address() as { port: number }).port;
  process.env.OPENWA_OTP_URL = `http://127.0.0.1:${port}/api/v1/apps/gym-manager`;
  process.env.OPENWA_OTP_API_KEY = "wa_live_test";
  try {
    await withSystem(async (tx) => tx.query("INSERT INTO users (gym_id,role,name,login,password_hash) VALUES ($1,'member','OTP User','9876543210',$2)", [gym, await hashPassword("pass-word-1")]));
    await requestOtpLogin("flow-gym", "9876543210", "2.2.2.2");
    expect(codes.get("919876543210")).toBe("123456");
    await expect(loginWithOtp("flow-gym", "9876543210", "000000", "2.2.2.2")).rejects.toMatchObject({ status: 401 });
    const { token } = await loginWithOtp("flow-gym", "9876543210", "123456", "2.2.2.2");
    expect(await getSession(token)).toMatchObject({ role: "member", gymId: gym, name: "OTP User" });
  } finally {
    delete process.env.OPENWA_OTP_URL;
    delete process.env.OPENWA_OTP_API_KEY;
    await new Promise<void>((r) => srv.close(() => r()));
  }
});

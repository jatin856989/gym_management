import { hashPassword, newToken } from "../src/lib/crypto";
import { withGym, withSystem } from "../src/lib/db";
import { recordPayment, sellPlan } from "../src/server/billing";

/** Sample gym for local development. Does nothing if any gym exists. */
export async function seed() {
  if (process.env.NODE_ENV === "production") throw new Error("sample data is for development only");
  if ((await withSystem((tx) => tx.query("SELECT 1 FROM gyms LIMIT 1"))).rowCount) return;
  const hash = await hashPassword("demo-pass-123");
  const gym = await withSystem(async (tx) => {
    const id = (await tx.query("INSERT INTO gyms (name, slug, state_code, checkin_secret, address) VALUES ('Demo Fitness','demo','27',$1,'Pune') RETURNING id", [newToken()])).rows[0].id as string;
    await tx.query("INSERT INTO users (gym_id, role, name, login, password_hash) VALUES ($1,'owner','Demo Owner','owner',$2),($1,'front_desk','Demo Desk','desk',$2),($1,'member','Sample Member 1','member',$2)", [id, hash]);
    return id;
  });
  await withGym(gym, async (tx) => {
    const plans = (await tx.query("INSERT INTO plans (gym_id, name, duration_days, price_paise) VALUES ($1,'Monthly',30,150000),($1,'Quarterly',90,400000),($1,'Yearly',365,1200000) RETURNING id, price_paise", [gym])).rows;
    for (let i = 1; i <= 30; i++) {
      const id = (await tx.query("INSERT INTO members (gym_id, name, phone, referral_code, user_id) VALUES ($1,$2,$3,$4,(SELECT id FROM users WHERE $5 AND login='member')) RETURNING id",
        [gym, `Sample Member ${i}`, `90000000${String(i).padStart(2, "0")}`, `DEMO${i}`, i === 1])).rows[0].id;
      const plan = plans[i % 3];
      const startsOn = new Date(Date.now() - (i % 28) * 86400_000).toISOString().slice(0, 10);
      const { invoice } = await sellPlan(tx, gym, { memberId: id, planId: plan.id, startsOn });
      await recordPayment(tx, gym, { invoiceId: invoice.id, method: i % 2 ? "upi" : "cash", amountPaise: i % 4 ? plan.price_paise : plan.price_paise / 2, idempotencyKey: `seed-${i}` });
    }
  });
}

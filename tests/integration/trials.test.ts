import { afterAll, expect, it } from "vitest";
import { closePools, withGym, withSystem } from "../../src/lib/db";
import { board, badges } from "../../src/server/engage";
import { me } from "../../src/server/fitness";
import { addLead } from "../../src/server/leads";
import { bookTrial, markTrial, openSlots } from "../../src/server/trials";
afterAll(closePools);
const makeGym = async (slug: string) => (await withSystem((tx) => tx.query("INSERT INTO gyms (name,slug,state_code,checkin_secret) VALUES ('T',$1,'27','s') RETURNING id", [slug]))).rows[0].id as string;
it("never overbooks a trial time, and lets people move their booking", async () => {
  const gym = await makeGym("trial-gym");
  const slots = await withGym(gym, async (tx) => { await tx.query("INSERT INTO trial_slots (gym_id,weekday,starts_at,capacity) SELECT $1,d,'23:59',2 FROM generate_series(0,6) d", [gym]); return openSlots(tx); });
  const [a, b] = [slots[1]!, slots[2]!], ids = await withGym(gym, async (tx) => { const o = []; for (let i = 0; i < 5; i++) o.push((await addLead(tx, gym, { name: "P", phone: String(i), source: "web" })).id); return o; });
  const r = await Promise.allSettled(ids.map((id) => withGym(gym, (tx) => bookTrial(tx, gym, id, a.id, a.on))));
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(2);
  const won = ids[r.findIndex((x) => x.status === "fulfilled")]!;
  await withGym(gym, (tx) => bookTrial(tx, gym, won, b.id, b.on));
  expect((await withGym(gym, openSlots)).find((s) => s.id === a.id && s.on === a.on)?.free).toBe(1);
  const id = (await withGym(gym, (tx) => tx.query("SELECT id FROM trial_bookings WHERE enquiry_id=$1 AND status='booked'", [won]))).rows[0].id;
  await withGym(gym, (tx) => markTrial(tx, id, true));
  expect((await withGym(gym, (tx) => tx.query("SELECT status FROM enquiries WHERE id=$1", [won]))).rows[0].status).toBe("trial_done");
});
it("lists only members who joined the board", async () => {
  const gym = await makeGym("board-gym");
  await withGym(gym, async (tx) => {
    const u = (await tx.query("INSERT INTO users (gym_id,role,name,login,password_hash) VALUES ($1,'member','A','a','x') RETURNING id", [gym])).rows[0].id;
    await tx.query("INSERT INTO members (gym_id,user_id,name,phone,referral_code,show_on_board) VALUES ($1,$2,'Asha Rao','1','1',true),($1,NULL,'Hidden Person','2','2',false)", [gym, u]);
    const m = await me(tx, u);
    expect((await board(tx, m)).top).toMatchObject([{ name: "Asha R", me: true, rank: 1 }]);
    expect((await badges(tx, m, 0)).every((x) => x.have === 0)).toBe(true);
  });
});

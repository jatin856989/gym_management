import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { closePools, withGym, withSystem } from "../../src/lib/db";
import * as fit from "../../src/server/fitness";
import { addLead, logCall } from "../../src/server/leads";

let gym: string, user: string, other: string;
const as = <T,>(fn: (tx: Parameters<Parameters<typeof withGym>[1]>[0], m: fit.Me) => Promise<T>, u = user) => withGym(gym, async (tx) => fn(tx, await fit.me(tx, u)));
beforeAll(async () => {
  gym = await withSystem(async (tx) => (await tx.query("INSERT INTO gyms (name,slug,state_code,checkin_secret) VALUES ('T','fit-gym','27','s') RETURNING id")).rows[0].id);
  [user, other] = await withGym(gym, async (tx) => { const ids = []; for (const n of ["1", "2"]) { const u = (await tx.query("INSERT INTO users (gym_id,role,name,login,password_hash) VALUES ($1,'member','M',$2,'x') RETURNING id", [gym, n])).rows[0].id; await tx.query("INSERT INTO members (gym_id,user_id,name,phone,referral_code) VALUES ($1,$2,'M',$3,$3)", [gym, u, n]); ids.push(u); } return ids; }) as [string, string];
});
afterAll(closePools);

it("customises a private copy and keeps it when switching back", async () => {
  await as((tx, m) => fit.chooseSplit(tx, gym, m.id, "ppl"));
  const s = (await as((tx, m) => fit.activeSplit(tx, m.id)))!;
  await as((tx, m) => fit.saveSplit(tx, m.id, s.id, "My PPL", s.days.slice(0, 2)));
  await expect(as((tx, m) => fit.saveSplit(tx, m.id, s.id, "Stolen", s.days), other)).rejects.toThrow(/not found/);
  await as((tx, m) => fit.chooseSplit(tx, gym, m.id, "bro")); await as((tx, m) => fit.chooseSplit(tx, gym, m.id, "ppl"));
  expect(await as((tx, m) => fit.activeSplit(tx, m.id))).toMatchObject({ name: "My PPL", days: { length: 2 } });
});
it("saves a retried workout once and spots a record", async () => {
  const s = (await as((tx, m) => fit.activeSplit(tx, m.id)))!;
  const w = (kg: number, id: string = randomUUID()) => ({ id, splitId: s.id, dayIndex: 0, durationSec: 60, sets: [{ ex: "bench", weight: kg, reps: 5 }, { ex: "bench", weight: kg, reps: 5 }] });
  const go = (x: ReturnType<typeof w>) => as((tx, m) => fit.finishWorkout(tx, gym, m, x));
  expect((await go(w(60))).records).toEqual([]);
  const heavy = w(65);
  expect((await go(heavy)).records).toEqual([{ ex: "bench", kg: 65, was: 60 }]);
  await go(heavy);
  expect((await as((tx, m) => fit.trainingSummary(tx, m))).week).toEqual({ n: 2, kg: 1250 });
  expect((await go(w(62))).records).toEqual([]);
});
it("refuses foods outside the member's diet", async () => {
  await as((tx, m) => fit.saveProfile(tx, gym, m.id, { sex: "male", age: 30, heightCm: 175, weightKg: 75, activity: 1.55, goal: "gain", diet: "veg" }));
  const { plan } = await as((tx, m) => fit.nutrition(tx, m));
  const meals = structuredClone(plan!.meals); meals[0]!.items.push({ food: "chicken", qty: 1 });
  await expect(as((tx, m) => fit.saveMeals(tx, m.id, meals))).rejects.toThrow(/diet type/);
});
it("merges repeat enquiries and schedules follow-ups", async () => {
  const lead = () => withGym(gym, (tx) => addLead(tx, gym, { name: "L", phone: "9", source: "web" }));
  const r = await Promise.all([lead(), lead(), lead()]);
  expect(new Set(r.map((x) => x.id)).size).toBe(1);
  await withGym(gym, (tx) => logCall(tx, gym, r[0]!.id, "call_later", user));
  const e = await withGym(gym, async (tx) => (await tx.query("SELECT status, next_follow_up_on - (now() AT TIME ZONE 'Asia/Kolkata')::date AS days FROM enquiries")).rows[0]);
  expect(e).toEqual({ status: "contacted", days: 3 });
  await withGym(gym, (tx) => logCall(tx, gym, r[0]!.id, "not_interested", user));
  await expect(withGym(gym, (tx) => logCall(tx, gym, r[0]!.id, "interested", user))).rejects.toThrow(/closed/);
});

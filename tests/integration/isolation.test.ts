import { afterAll, beforeAll, expect, it } from "vitest";
import { closePools, withGym, withSystem } from "../../src/lib/db";
import { decrypt, encrypt, hashPassword, verifyPassword } from "../../src/lib/crypto";

let a: string, b: string;
const addMember = (gym: string, phone: string) => withGym(gym, async (tx) =>
  (await tx.query("INSERT INTO members (gym_id, name, phone, referral_code) VALUES ($1, 'Test', $2, $2) RETURNING id", [gym, phone])).rows[0].id as string);

beforeAll(async () => {
  [a, b] = await withSystem(async (tx) => (await tx.query(
    "INSERT INTO gyms (name, slug, state_code, checkin_secret) VALUES ('A','gym-a','27','x'),('B','gym-b','29','y') RETURNING id")).rows.map((r) => r.id)) as [string, string];
  await addMember(a, "9000000001");
  await addMember(b, "9000000002");
});
afterAll(closePools);

it("shows a gym only its own rows", async () => {
  const rows = await withGym(a, async (tx) => (await tx.query("SELECT gym_id FROM members")).rows);
  expect(rows).toEqual([{ gym_id: a }]);
  expect((await withGym(a, (tx) => tx.query("SELECT id FROM gyms"))).rows).toEqual([{ id: a }]);
});
it("blocks writing into another gym", async () => {
  await expect(withGym(a, (tx) => tx.query("INSERT INTO members (gym_id, name, phone, referral_code) VALUES ($1,'X','1','1')", [b]))).rejects.toThrow(/row-level security/);
  expect((await withGym(a, (tx) => tx.query("UPDATE members SET name='X' WHERE gym_id=$1", [b]))).rowCount).toBe(0);
});
it("does not carry a gym over to the next request on a pooled connection", async () => {
  for (let i = 0; i < 20; i++) {
    const gym = i % 2 ? a : b;
    const rows = await withGym(gym, async (tx) => (await tx.query("SELECT gym_id FROM members")).rows);
    expect(rows.every((r) => r.gym_id === gym)).toBe(true);
  }
});
it("keeps sessions and payment deletion out of reach of the web role", async () => {
  await expect(withGym(a, (tx) => tx.query("SELECT * FROM sessions"))).rejects.toThrow(/permission denied/);
  await expect(withGym(a, (tx) => tx.query("DELETE FROM payments"))).rejects.toThrow(/permission denied/);
});
it("hashes passwords and encrypts secrets", async () => {
  const h = await hashPassword("correct horse");
  expect(await verifyPassword(h, "correct horse")).toBe(true);
  expect(await verifyPassword(h, "wrong")).toBe(false);
  const s = encrypt("key");
  expect(decrypt(s)).toBe("key");
  expect(() => decrypt(s.slice(0, -4) + "AAAA")).toThrow();
});

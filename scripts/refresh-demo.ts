// Rebuilds the sample gym's meal plans and hides members left behind by the walkthrough.
import { closePools, withGym, withSystem } from "../src/lib/db";
import { saveProfile } from "../src/server/fitness";
process.loadEnvFile(".env.local");
const gym = (await withSystem((t) => t.query("SELECT id FROM gyms WHERE slug = 'demo'"))).rows[0].id as string;
await withGym(gym, async (t) => {
  const plans = (await t.query("SELECT member_id, profile FROM nutrition_plans")).rows;
  for (const p of plans) await saveProfile(t, gym, p.member_id, p.profile);
  // Real sessions take longer than a minute; these come from the browser journey.
  await t.query("DELETE FROM workouts WHERE duration_sec < 60");
  const hidden = await t.query("UPDATE members SET deleted_at = now() WHERE name = 'Smoke Test' AND deleted_at IS NULL");
  console.log("meal plans rebuilt:", plans.length, "test members hidden:", hidden.rowCount);
});
await withSystem((t) => t.query("UPDATE gyms SET is_active = false WHERE slug LIKE 'journey-%'"));
await closePools();

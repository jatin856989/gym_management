import { randomUUID } from "node:crypto";
import { withGym, withSystem } from "../src/lib/db";
import { chooseSplit, saveProfile } from "../src/server/fitness";
import type { SplitDay } from "../src/data/exercises";

const NAMES = "Arjun Mehta,Priya Nair,Rohan Kulkarni,Sneha Patil,Vikram Singh,Ananya Rao,Karan Malhotra,Ishita Shah,Aditya Joshi,Meera Iyer,Rahul Verma,Pooja Deshmukh,Siddharth Jain,Neha Gupta,Amit Pawar,Kavya Reddy,Nikhil Bhatt,Riya Kapoor,Sameer Khan,Tanvi More,Harsh Agarwal,Divya Menon,Manish Yadav,Shreya Das,Yash Thakur,Simran Kaur,Varun Chopra,Aarti Kale,Farhan Ali,Nisha Bose".split(",");
const LEADS: [string, string, string, string, number, number][] = [
  ["Gaurav Sethi", "referral", "Build muscle", "new", 82, 0], ["Lakshmi Pillai", "web", "Lose fat", "new", 61, 0], ["Omkar Shinde", "walk_in", "Get stronger", "contacted", 74, 0], ["Zoya Sheikh", "qr", "General fitness", "contacted", 48, -1],
  ["Pranav Desai", "web", "Build muscle", "trial_booked", 78, 1], ["Rekha Jadhav", "referral", "Lose fat", "trial_booked", 85, 0], ["Dev Chauhan", "walk_in", "Build muscle", "trial_done", 90, 0], ["Mitali Sen", "qr", "Yoga and mobility", "trial_done", 70, 2]];

/** Fictional activity for the sample gym only. Runs once. */
export async function demoData() {
  if (process.env.NODE_ENV === "production") throw new Error("sample data is for development only");
  const gym = (await withSystem((tx) => tx.query("SELECT id FROM gyms WHERE slug = 'demo'"))).rows[0]?.id as string | undefined;
  if (!gym) return;
  await withGym(gym, async (tx) => {
    if ((await tx.query("SELECT 1 FROM workouts LIMIT 1")).rowCount) return;
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; // repeatable
    const today = (await tx.query("SELECT (now() AT TIME ZONE timezone)::date::text AS d FROM gyms")).rows[0].d as string;
    const members = (await tx.query("SELECT id, name, user_id FROM members WHERE name LIKE 'Sample Member %' ORDER BY length(name), name")).rows as { id: string; user_id: string | null }[];
    for (const [i, m] of members.entries()) {
      await tx.query("UPDATE members SET name=$2, joined_on=$3::date - $4::int WHERE id=$1", [m.id, NAMES[i], today, 40 + i * 6]);
      if (m.user_id) await tx.query("UPDATE users SET name=$2 WHERE id=$1", [m.user_id, NAMES[i]]);
      const quit = i % 6 === 5 ? 12 + i : 0;
      for (let ago = 35; ago >= quit; ago--) {
        if (rnd() > (i === 0 ? 0.75 : 0.5)) continue;
        const hour = rnd() < 0.42 ? 6 + Math.floor(rnd() * 4) : rnd() < 0.85 ? 17 + Math.floor(rnd() * 5) : 11 + Math.floor(rnd() * 5);
        await tx.query(`INSERT INTO check_ins (gym_id, member_id, method, visit_on, checked_in_at) SELECT $1,$2,'qr',$3::date-$4::int, t FROM (SELECT ($3::date-$4::int + make_interval(hours=>$5, mins=>$6)) AT TIME ZONE 'Asia/Kolkata' AS t) x WHERE t <= now() ON CONFLICT DO NOTHING`, [gym, m.id, today, ago, hour, Math.floor(rnd() * 60)]);
      }
      await tx.query("UPDATE members SET last_visit_at=(SELECT max(checked_in_at) FROM check_ins WHERE member_id=$1) WHERE id=$1", [m.id]);
    }
    await tx.query("UPDATE payments SET paid_at = now() - make_interval(days => (substr(idempotency_key,6)::int * 5) % 14) WHERE idempotency_key ~ '^seed-[0-9]+$'");
    const me = members[0]!;
    await chooseSplit(tx, gym, me.id, "ppl");
    await saveProfile(tx, gym, me.id, { sex: "male", age: 27, heightCm: 175, weightKg: 74, activity: 1.55, goal: "gain", diet: "nonveg" });
    const split = (await tx.query("SELECT id, days FROM member_splits WHERE member_id=$1 AND is_active", [me.id])).rows[0] as { id: string; days: SplitDay[] };
    const kg: Record<string, number> = { bench: 60, "incline-db": 20, ohp: 35, lateral: 8, pushdown: 25, row: 50, pulldown: 50, "seated-row": 45, "face-pull": 20, curl: 25, squat: 80, rdl: 70, "leg-press": 140, "leg-curl": 35, calf: 60 };
    let n = 0;
    for (let ago = 33; ago >= 1; ago--) {
      if (ago % 7 === 0 || ago % 7 === 3) continue;
      const di = n % 3, id = randomUUID(), week = Math.floor(n / 6), d = split.days[di]!; n++;
      const sets = d.moves.flatMap((m) => Array.from({ length: m.sets }, (_, k) => [m.ex, k + 1, kg[m.ex]! + week * 2.5, m.reps] as const));
      await tx.query("INSERT INTO workouts (id,gym_id,member_id,split_id,day_index,title,trained_on,duration_sec,volume_kg,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7::date-$8::int,$9,$10,now()-make_interval(days=>$8::int))", [id, gym, me.id, split.id, di, d.name, today, ago, 3000 + Math.floor(rnd() * 1200), sets.reduce((s, x) => s + x[2] * x[3], 0)]);
      await tx.query("INSERT INTO workout_sets (gym_id,workout_id,member_id,exercise,set_no,weight_kg,reps) SELECT $1,$2,$3,* FROM unnest($4::text[],$5::int[],$6::numeric[],$7::int[])", [gym, id, me.id, sets.map((s) => s[0]), sets.map((s) => s[1]), sets.map((s) => s[2]), sets.map((s) => s[3])]);
    }
    await tx.query(`INSERT INTO classes (gym_id,name,weekday,starts_at,duration_min,capacity) SELECT $1,n,d,t::time,m,c FROM (VALUES ('Power Yoga',1,'07:00',60,15),('HIIT 30',1,'18:30',30,12),('Spin',2,'19:00',45,10),('Zumba',3,'18:00',60,20),('Power Yoga',4,'07:00',60,15),('Mobility',5,'08:00',45,15),('HIIT 30',5,'18:30',30,12),('Bootcamp',6,'07:30',60,20),('Zumba',0,'09:00',60,20)) v(n,d,t,m,c)`, [gym]);
    for (const [i, [name, source, goal, status, score, due]] of LEADS.entries()) await tx.query("INSERT INTO enquiries (gym_id,name,phone,source,goal,status,score,next_follow_up_on,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date+$9::int,now()-make_interval(days=>$10))", [gym, name, `90000001${String(i).padStart(2, "0")}`, source, goal, status, score, today, due, i]);
  });
  console.log("demo activity ready");
}
/** Local admin login, trial times, and a few members on the leaderboard. Safe to run again. */
export async function demoExtras() {
  if (process.env.NODE_ENV === "production") throw new Error("sample data is for development only");
  const gym = await withSystem(async (tx) => { const g = (await tx.query("SELECT id FROM gyms WHERE slug='demo'")).rows[0]; if (g) await tx.query("INSERT INTO users (role,name,login,password_hash) SELECT 'admin','Platform Admin','admin',password_hash FROM users WHERE gym_id=$1 AND login='owner' ON CONFLICT DO NOTHING", [g.id]); return g?.id as string | undefined; });
  if (!gym) return;
  await withGym(gym, async (tx) => {
    if ((await tx.query("SELECT 1 FROM trial_slots LIMIT 1")).rowCount) return;
    await tx.query("INSERT INTO trial_slots (gym_id,weekday,starts_at,capacity) SELECT $1, d, t::time, 4 FROM generate_series(1,6) d, (VALUES ('08:00'),('18:00')) v(t)", [gym]);
    await tx.query("UPDATE gyms SET timings='Open 5 am to 10 pm, Sundays till noon'");
    await tx.query("UPDATE members SET show_on_board=true WHERE phone < '9000000015' AND deleted_at IS NULL");
    await tx.query("INSERT INTO body_weights (gym_id,member_id,weighed_on,kg) SELECT $1, m.id, current_date - i*4, 74 - i*0.35 FROM members m, generate_series(1,8) i WHERE m.referral_code='DEMO1'", [gym]);
    await tx.query("INSERT INTO trial_bookings (gym_id,slot_id,enquiry_id,trial_on,status) SELECT DISTINCT ON (e.id) $1, s.id, e.id, d::date, CASE WHEN e.status='trial_done' THEN 'showed' ELSE 'booked' END FROM enquiries e, generate_series(current_date-5,current_date+5,'1 day') d JOIN trial_slots s ON s.weekday=extract(dow FROM d) WHERE (e.status='trial_done' AND d < current_date) OR (e.status='trial_booked' AND d > current_date) ORDER BY e.id, d", [gym]);
  });
}

export type Muscle = "Chest" | "Back" | "Shoulders" | "Biceps" | "Triceps" | "Quads" | "Hamstrings" | "Glutes" | "Calves" | "Core";
export type Exercise = { key: string; name: string; muscle: Muscle; gear: string; cue: string };

const raw = `bench|Barbell bench press|Chest|Barbell|Shoulder blades back and down. Lower to mid-chest.
incline-db|Incline dumbbell press|Chest|Dumbbell|Bench at about 30 degrees. Press up and slightly in.
machine-press|Machine chest press|Chest|Machine|Handles level with mid-chest. Don't lock out hard.
cable-fly|Cable fly|Chest|Cable|Soft elbows. Bring your hands together in a wide arc.
pushup|Push-up|Chest|Bodyweight|Straight line from head to heels. Chest close to the floor.
dips|Dips|Chest|Bodyweight|Lean forward a little. Stop when your shoulders feel stretched.
deadlift|Deadlift|Back|Barbell|Bar over mid-foot. Flat back, then push the floor away.
row|Barbell row|Back|Barbell|Hinge at the hips. Pull to your lower ribs.
pulldown|Lat pulldown|Back|Cable|Pull your elbows to your sides. Don't swing.
pullup|Pull-up|Back|Bodyweight|Start from a full hang. Lead with your chest.
seated-row|Seated cable row|Back|Cable|Sit tall. Squeeze your shoulder blades together.
db-row|One-arm dumbbell row|Back|Dumbbell|Pull your elbow towards your hip.
inverted-row|Inverted row|Back|Bodyweight|Body straight. Pull your chest to the bar.
ohp|Overhead press|Shoulders|Barbell|Squeeze your glutes. Bar travels straight up.
db-press|Dumbbell shoulder press|Shoulders|Dumbbell|Elbows slightly in front. Press without arching.
lateral|Lateral raise|Shoulders|Dumbbell|Lead with your elbows. Stop at shoulder height.
face-pull|Face pull|Shoulders|Cable|Pull to eye level and turn your knuckles back.
rear-fly|Rear delt fly|Shoulders|Dumbbell|Hinge forward. Open your arms wide.
pike|Pike push-up|Shoulders|Bodyweight|Hips high. Lower the top of your head to the floor.
curl|Barbell curl|Biceps|Barbell|Elbows stay at your sides.
hammer|Hammer curl|Biceps|Dumbbell|Palms face each other the whole time.
incline-curl|Incline dumbbell curl|Biceps|Dumbbell|Let your arms hang behind you. Curl slowly.
pushdown|Triceps pushdown|Triceps|Cable|Pin your elbows. Straighten fully.
overhead-ext|Overhead triceps extension|Triceps|Dumbbell|Elbows point up. Lower behind your head.
close-bench|Close-grip bench press|Triceps|Barbell|Hands at shoulder width. Elbows tucked.
squat|Back squat|Quads|Barbell|Brace, sit between your hips, knees over toes.
front-squat|Front squat|Quads|Barbell|Elbows high. Stay upright.
leg-press|Leg press|Quads|Machine|Lower until your hips are about to lift, then press.
leg-ext|Leg extension|Quads|Machine|Pause for a second at the top.
lunge|Walking lunge|Quads|Dumbbell|Long step. Back knee close to the floor.
split-squat|Bulgarian split squat|Quads|Dumbbell|Back foot on the bench. Drop straight down.
bw-squat|Bodyweight squat|Quads|Bodyweight|Heels down, chest up.
rdl|Romanian deadlift|Hamstrings|Barbell|Push your hips back until your hamstrings stretch.
leg-curl|Leg curl|Hamstrings|Machine|Lower slowly for three seconds.
hip-thrust|Hip thrust|Glutes|Barbell|Chin tucked. Squeeze hard at the top.
glute-bridge|Glute bridge|Glutes|Bodyweight|Push through your heels and pause at the top.
calf|Standing calf raise|Calves|Machine|Full stretch at the bottom, pause at the top.
plank|Plank|Core|Bodyweight|Count each second as one rep. Ribs down, glutes tight.
hanging-raise|Hanging leg raise|Core|Bodyweight|Lift with your abs, don't swing.
cable-crunch|Cable crunch|Core|Cable|Curl your ribs towards your hips.
dead-bug|Dead bug|Core|Bodyweight|Keep your lower back flat on the floor.`;

export const EXERCISES: Exercise[] = raw.split("\n").map((l) => {
  const [key, name, muscle, gear, cue] = l.split("|") as [string, string, Muscle, string, string];
  return { key, name, muscle, gear, cue };
});
export const EXERCISE = new Map(EXERCISES.map((e) => [e.key, e]));

export type Move = { ex: string; sets: number; reps: number; rest: number };
export type SplitDay = { name: string; moves: Move[] };
export type Split = { key: string; name: string; level: string; perWeek: number; goal: string; about: string; days: SplitDay[] };

/** "bench 4x6 150" means 4 sets of 6 with 150 seconds of rest. */
const day = (name: string, spec: string): SplitDay => ({ name, moves: spec.split(",").map((s) => {
  const [ex, sr, rest] = s.trim().split(" ") as [string, string, string?];
  const [sets, reps] = sr.split("x").map(Number) as [number, number];
  return { ex, sets, reps, rest: Number(rest ?? 90) };
}) });
const push = day("Push", "bench 4x6 150, incline-db 3x10, ohp 3x8 120, lateral 3x15 60, pushdown 3x12 60");
const pull = day("Pull", "row 4x8 120, pulldown 3x10, seated-row 3x12, face-pull 3x15 60, curl 3x10 60");
const legs = day("Legs", "squat 4x6 180, rdl 3x8 120, leg-press 3x12, leg-curl 3x12 60, calf 4x15 60");

export const SPLITS: Split[] = [
  { key: "ppl", name: "Push Pull Legs", level: "Intermediate", perWeek: 6, goal: "Muscle", about: "Every muscle twice a week. The classic for building size.", days: [push, pull, legs] },
  { key: "upper-lower", name: "Upper Lower", level: "Intermediate", perWeek: 4, goal: "Muscle and strength", about: "Four solid days with three to recover.", days: [
    day("Upper strength", "bench 4x5 180, row 4x6 150, ohp 3x8 120, pulldown 3x10, curl 3x10 60"), day("Lower strength", "squat 4x5 180, rdl 3x8 150, leg-press 3x10 120, calf 4x12 60, plank 3x45 60"),
    day("Upper volume", "incline-db 4x10, seated-row 4x12, lateral 4x15 60, cable-fly 3x12 60, pushdown 3x12 60, hammer 3x12 60"), day("Lower volume", "front-squat 3x8 150, hip-thrust 4x10 120, leg-curl 4x12 60, lunge 3x12, calf 4x15 60")] },
  { key: "full-body", name: "Full Body Basics", level: "Beginner", perWeek: 3, goal: "First 3 months", about: "New to the gym? Learn the main lifts three days a week.", days: [
    day("Full body A", "leg-press 3x10 120, machine-press 3x10, pulldown 3x10, dead-bug 3x10 60"), day("Full body B", "rdl 3x10 120, db-press 3x10, seated-row 3x10, plank 3x30 60"), day("Full body C", "bw-squat 3x15, incline-db 3x10, db-row 3x10, glute-bridge 3x15 60")] },
  { key: "bro", name: "One Muscle a Day", level: "Intermediate", perWeek: 5, goal: "Muscle", about: "Chest, back, legs, shoulders, arms. A full session for each.", days: [
    day("Chest", "bench 4x8 150, incline-db 4x10, machine-press 3x12, cable-fly 3x15 60, dips 3x10"), day("Back", "deadlift 3x5 180, pulldown 4x10, row 4x8 120, db-row 3x12, face-pull 3x15 60"), legs,
    day("Shoulders", "ohp 4x8 120, db-press 3x10, lateral 4x15 60, rear-fly 4x15 60"), day("Arms", "close-bench 4x8 120, curl 4x10 60, overhead-ext 3x12 60, incline-curl 3x12 60, pushdown 3x15 60, hammer 3x12 60")] },
  { key: "strength", name: "Heavy Fives", level: "Intermediate", perWeek: 3, goal: "Strength", about: "Big barbell lifts, five reps, add weight when you can.", days: [
    day("Day A", "squat 5x5 180, bench 5x5 180, row 5x5 180"), day("Day B", "squat 5x5 180, ohp 5x5 180, deadlift 1x5 180")] },
  { key: "glutes", name: "Glutes and Shape", level: "All levels", perWeek: 4, goal: "Lower body", about: "Glute-focused days balanced with upper body work.", days: [
    day("Glutes heavy", "hip-thrust 4x8 150, rdl 3x10 120, split-squat 3x10, calf 3x15 60"), day("Upper body", "pulldown 3x10, db-press 3x10, seated-row 3x12, lateral 3x15 60, dead-bug 3x10 60"), day("Glutes volume", "leg-press 4x12 120, lunge 3x12, leg-curl 3x12 60, glute-bridge 3x20 60")] },
  { key: "home", name: "No Equipment", level: "All levels", perWeek: 3, goal: "Travel days", about: "Keep your streak alive from a hotel room or home.", days: [
    day("Upper body", "pushup 4x12, pike 3x8, inverted-row 3x10, plank 3x40 60"), day("Lower body", "bw-squat 4x20, glute-bridge 4x15 60, dead-bug 3x10 60"), day("Everything", "pushup 3x15 60, bw-squat 3x20 60, inverted-row 3x10 60, plank 3x45 60")] },
];

import { expect, it } from "vitest";
import { EXERCISE, EXERCISES, SPLITS } from "../src/data/exercises";
import { allowed, buildMeals, FOOD, FOODS, targets, totals, type Diet } from "../src/data/foods";

it("every split uses real exercises and sensible numbers", () => {
  expect(new Set(EXERCISES.map((e) => e.key)).size).toBe(EXERCISES.length);
  for (const s of SPLITS) for (const d of s.days) for (const m of d.moves) {
    expect(EXERCISE.has(m.ex), `${s.key}: ${m.ex}`).toBe(true);
    expect(m.sets > 0 && m.reps > 0 && m.rest >= 30).toBe(true);
  }
});
it("food calories roughly match their macros", () => {
  for (const f of FOODS) expect(Math.abs(f.p * 4 + f.c * 4 + f.f * 9 - f.kcal), f.name).toBeLessThan(Math.max(20, f.kcal * 0.15));
});
it("diet plans respect food rules, hit calories and protein, and keep portions normal", () => {
  for (const diet of ["jain", "veg", "egg", "nonveg"] as Diet[]) for (const weightKg of [50, 60, 74, 90]) for (const goal of ["lose", "maintain", "gain"] as const) for (const sex of ["male", "female"] as const) {
    const t = targets({ sex, age: 28, heightCm: sex === "male" ? 175 : 162, weightKg, activity: 1.55, goal, diet });
    const items = buildMeals(diet, t.kcal, t.protein).flatMap((m) => m.items), got = totals(items), at = `${diet} ${sex} ${weightKg} ${goal}: ${got.kcal}/${t.kcal} kcal, ${got.p}/${t.protein} g`;
    for (const i of items) { expect(allowed(FOOD.get(i.food)!, diet), i.food).toBe(true); expect(i.qty, `${at} ${i.food}`).toBeLessThanOrEqual(4); }
    expect(Math.abs(got.kcal - t.kcal), at).toBeLessThan(t.kcal * 0.06);
    expect(got.p, at).toBeGreaterThan(t.protein * 0.92);
    // Light people have low targets that normal meals exceed. Up to 22% of calories from protein is still ordinary.
    expect(got.p, at).toBeLessThan(Math.max(t.protein * 1.45, (got.kcal * 0.22) / 4));
  }
});
it("never suggests fewer than the safe minimum calories", () => {
  expect(targets({ sex: "female", age: 70, heightCm: 145, weightKg: 40, activity: 1.2, goal: "lose", diet: "veg" }).kcal).toBe(1200);
  const t = targets({ sex: "male", age: 28, heightCm: 175, weightKg: 75, activity: 1.55, goal: "gain", diet: "veg" });
  expect(t.kcal).toBeGreaterThan(2700); expect(t.kcal).toBeLessThan(3000);
});

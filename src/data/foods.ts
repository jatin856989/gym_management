export type Diet = "jain" | "veg" | "egg" | "nonveg";
export type Food = { key: string; name: string; serving: string; kcal: number; p: number; c: number; f: number; diet: Diet; kind: "protein" | "carb" | "extra" };

// Approximate values per serving for home-style cooking. The app says so to members.
const raw = `roti|Roti|1 medium|110|3.5|21|1.5|jain|carb
rice|Cooked rice|1 cup, 150 g|195|4|43|0.4|jain|carb
oats|Oats with water|40 g dry|155|5|27|3|jain|carb
poha|Poha without onion|1 plate|250|5|45|6|jain|carb
idli|Idli|2 pieces|120|4|25|0.5|jain|carb
dosa|Plain dosa|1 medium|165|4|28|4|jain|carb
upma|Upma|1 cup|230|6|36|7|veg|carb
bread|Brown bread|2 slices|150|6|27|2|veg|carb
sweet-potato|Boiled sweet potato|150 g|130|2|30|0.2|veg|carb
paneer|Paneer|100 g|290|18|4|23|jain|protein
low-paneer|Low-fat paneer|100 g|190|22|6|9|jain|protein
tofu|Tofu|100 g|120|13|3|7|jain|protein
soya|Soya chunks|50 g dry|172|26|16|0.5|jain|protein
dal|Dal|1 cup|180|11|27|3|jain|protein
rajma|Rajma without onion or garlic|1 cup|220|13|36|3|jain|protein
chana|Boiled chickpeas|1 cup|240|13|40|4|jain|protein
sprouts|Moong sprouts|1 cup|100|8|17|0.5|jain|protein
curd|Curd|1 cup, 200 g|130|7|10|7|jain|protein
greek|Greek yogurt|150 g|110|15|6|3|jain|protein
milk|Toned milk|250 ml|150|8|12|7.5|jain|protein
whey|Whey protein|1 scoop|120|24|3|1.5|jain|protein
eggs|Boiled eggs|2 whole|145|12.5|1|10|egg|protein
egg-whites|Egg whites|4 whites|70|14|1|0.2|egg|protein
omelette|Masala omelette|2 eggs|190|13|3|14|egg|protein
chicken|Grilled chicken breast|150 g|245|46|0|5.5|nonveg|protein
chicken-curry|Chicken curry|1 cup|290|28|8|16|nonveg|protein
fish|Grilled fish|150 g|190|35|0|5|nonveg|protein
banana|Banana|1 medium|105|1.3|27|0.4|jain|extra
apple|Apple|1 medium|95|0.5|25|0.3|jain|extra
almonds|Almonds|10 pieces|70|2.5|2.5|6|jain|extra
peanut-butter|Peanut butter|1 tablespoon|95|4|3|8|jain|extra
makhana|Roasted makhana|30 g|105|3|23|0.2|jain|extra
sabzi|Mixed sabzi without onion or garlic|1 cup|110|3|12|6|jain|extra
salad|Cucumber and tomato salad|1 bowl|40|2|8|0.3|jain|extra
chaas|Chaas|1 glass|45|2.5|4|2|jain|extra`;

export const FOODS: Food[] = raw.split("\n").map((l) => {
  const [key, name, serving, kcal, p, c, f, diet, kind] = l.split("|") as string[];
  return { key, name, serving, kcal: +kcal!, p: +p!, c: +c!, f: +f!, diet, kind } as Food;
});
export const FOOD = new Map(FOODS.map((f) => [f.key, f]));
const ORDER: Diet[] = ["jain", "veg", "egg", "nonveg"];
export const allowed = (f: Food, d: Diet) => ORDER.indexOf(f.diet) <= ORDER.indexOf(d);

export type Item = { food: string; qty: number };
export type Meal = { name: string; items: Item[] };
export const MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"] as const;

const T: Record<Diet, string[]> = {
  jain: ["oats 1,milk 1,whey 1,almonds 1", "roti 3,dal 1,low-paneer 1,sabzi 1,salad 1", "greek 1,banana 1,makhana 1", "rice 1,rajma 1,soya 1,curd 1"],
  veg: ["oats 1,milk 1,whey 1,banana 1", "roti 3,dal 1,low-paneer 1,sabzi 1", "greek 1,almonds 1,sprouts 1", "roti 2,soya 1,curd 1,salad 1,rice 1"],
  egg: ["bread 1,omelette 1,egg-whites 1,milk 1", "roti 3,dal 1,low-paneer 1,sabzi 1", "whey 1,banana 1,almonds 1", "rice 1,eggs 1,egg-whites 1,chana 1,salad 1"],
  nonveg: ["bread 1,omelette 1,egg-whites 1,banana 1", "rice 1,chicken 1,dal 1,salad 1,roti 1", "whey 1,greek 1,almonds 1", "roti 3,fish 1,sabzi 1,curd 1"],
};

export function totals(items: Item[]) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const i of items) {
    const f = FOOD.get(i.food);
    if (f) { t.kcal += f.kcal * i.qty; t.p += f.p * i.qty; t.c += f.c * i.qty; t.f += f.f * i.qty; }
  }
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) };
}

/** Largest sensible portion of a food in one meal, in servings. */
const most = (f: Food) => (f.key === "roti" ? 4 : f.key === "rice" ? 2.5 : f.key === "whey" ? 1 : f.kind === "extra" ? 1.5 : 2);

/** Starts from a balanced day, then shifts portions by half servings to fit both calories and protein. */
export function buildMeals(diet: Diet, kcal: number, protein: number): Meal[] {
  const meals = T[diet].map((spec, i) => ({ name: MEALS[i]!, items: spec.split(",").map((s) => { const [food, q] = s.split(" ") as [string, string]; return { food, qty: +q }; }) }));
  const all = meals.flatMap((m) => m.items), foods = all.map((i) => FOOD.get(i.food)!), start = all.map((i) => i.qty);
  const cost = () => {
    let k = 0, p = 0, odd = 0;
    all.forEach((i, n) => { k += foods[n]!.kcal * i.qty; p += foods[n]!.p * i.qty; odd += (i.qty - start[n]!) ** 2; });
    // Missing protein matters more than a little extra.
    return Math.abs(k - kcal) / kcal * 6 + Math.max(0, protein - p) / protein * 5 + Math.max(0, p - protein * 1.1) / protein * 2 + odd * 0.012;
  };
  const moves = all.flatMap((_, n) => [[n, 0.5], [n, -0.5]] as const);
  // A supplement may drop out completely. Real food keeps at least half a serving.
  const fits = (n: number) => all[n]!.qty >= (foods[n]!.key === "whey" ? 0 : 0.5) && all[n]!.qty <= Math.max(most(foods[n]!), start[n]!);
  for (let round = 0; round < 40; round++) {
    let best = cost() - 1e-9, pick: (readonly [number, number])[] | null = null;
    for (const x of moves) {
      all[x[0]]!.qty += x[1];
      if (fits(x[0])) {
        if (cost() < best) { best = cost(); pick = [x]; }
        for (const y of moves) { all[y[0]]!.qty += y[1]; if (fits(x[0]) && fits(y[0]) && cost() < best) { best = cost(); pick = [x, y]; } all[y[0]]!.qty -= y[1]; }
      }
      all[x[0]]!.qty -= x[1];
    }
    if (!pick) break;
    for (const [n, d] of pick) all[n]!.qty += d;
  }
  return meals.map((m) => ({ ...m, items: m.items.filter((i) => i.qty > 0) }));
}

export type Profile = { sex: "male" | "female"; age: number; heightCm: number; weightKg: number; activity: number; goal: "lose" | "maintain" | "gain"; diet: Diet };

/** Mifflin-St Jeor estimate with modest changes and a safe minimum. Adults only. */
export function targets(p: Profile) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "male" ? 5 : -161);
  const want = bmr * p.activity * { lose: 0.82, maintain: 1, gain: 1.1 }[p.goal];
  const kcal = Math.round(Math.max(want, p.sex === "male" ? 1500 : 1200) / 10) * 10;
  // Protein is based on at most a BMI-25 weight, so heavier people don't get an extreme number.
  const base = Math.min(p.weightKg, 25 * (p.heightCm / 100) ** 2);
  const protein = Math.round(base * (p.goal === "maintain" ? 1.5 : 1.7));
  const fat = Math.round((kcal * 0.27) / 9);
  return { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) };
}

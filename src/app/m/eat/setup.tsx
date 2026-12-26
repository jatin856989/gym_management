"use client";
import { useActionState } from "react";
import type { Profile } from "../../../data/foods";
import { saveProfile } from "../../../server/member-actions";
export function Setup({ profile }: { profile?: Profile }) {
  const [state, run, busy] = useActionState(saveProfile, {});
  const choice = (name: keyof Profile, label: string, options: [string, string][], fallback: string) => <fieldset><legend className="mb-2 font-medium">{label}</legend><div className="grid grid-cols-2 gap-2">{options.map(([v, l]) => <label key={v} className="flex min-h-12 items-center justify-center rounded-xl bg-raised px-3 text-center font-medium has-checked:bg-yellow has-checked:text-ink has-focus-visible:outline-3 has-focus-visible:outline-chalk"><input type="radio" name={name} value={v} defaultChecked={String(profile?.[name] ?? fallback) === v} className="sr-only" />{l}</label>)}</div></fieldset>;
  const number = (name: keyof Profile, label: string) => <label className="block text-sm font-medium">{label}<input name={name} inputMode="decimal" defaultValue={profile?.[name]} className="field" aria-invalid={!!state.fields?.[name]} aria-describedby={`${name}-e`} /><span id={`${name}-e`} className="text-alert">{state.fields?.[name]}</span></label>;
  return <><header><h1>Your food plan</h1><p className="mt-2 text-dim">Answer a few questions. You get a calorie and protein target with a full day of Indian meals.</p></header>
    <form action={run} className="space-y-6" noValidate>{choice("goal", "What do you want?", [["lose", "Lose fat"], ["gain", "Build muscle"], ["maintain", "Stay the same"]], "gain")}{choice("diet", "How do you eat?", [["veg", "Vegetarian"], ["egg", "Veg with eggs"], ["nonveg", "Non-veg"], ["jain", "Jain"]], "veg")}{choice("sex", "Used for the calorie formula", [["male", "Male"], ["female", "Female"]], "male")}
      <div className="grid grid-cols-3 gap-3">{number("age", "Age")}{number("heightCm", "Height, cm")}{number("weightKg", "Weight, kg")}</div>{choice("activity", "How active are you?", [["1.2", "Mostly sitting"], ["1.375", "1 to 3 workouts a week"], ["1.55", "3 to 5 workouts a week"], ["1.725", "6 or more a week"]], "1.55")}
      <p className="text-sm text-dim">These are estimates for healthy adults. If you are pregnant, have diabetes, kidney disease or another condition, ask your doctor or a dietitian first.</p><p role="alert" className="text-alert">{state.error}</p><button className="btn w-full" disabled={busy}>{busy ? "Building your plan..." : "Build my plan"}</button></form></>;
}

import * as fit from "../../../server/fitness";
import { asGym } from "../../../server/session";
import { Eat } from "./eat";
import { Setup } from "./setup";
export default async function EatPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const d = await asGym("self.use", async (tx, s) => fit.nutrition(tx, await fit.me(tx, s.userId)));
  if (!d.plan || (await searchParams).setup) return <Setup profile={d.plan?.profile} />;
  return <Eat plan={d.plan} log={d.log} glasses={d.glasses} />;
}

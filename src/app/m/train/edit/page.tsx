import { redirect } from "next/navigation";
import * as fit from "../../../../server/fitness";
import { asGym } from "../../../../server/session";
import { Editor } from "./editor";
export default async function Edit() {
  const split = await asGym("self.use", async (tx, s) => fit.activeSplit(tx, (await fit.me(tx, s.userId)).id));
  if (!split) redirect("/m/train/library");
  return <Editor split={split} />;
}

import { notFound } from "next/navigation";
import { z } from "zod";
import { asGym } from "../../../../server/session";
import { Editor } from "../../../m/train/edit/editor";
export default async function EditProgram({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!z.uuid().safeParse(id).success) notFound();
  const p = (await asGym("programs.write", (tx) => tx.query("SELECT id, title AS name, content AS days FROM programs WHERE id=$1 AND kind='workout'", [id]))).rows[0]; if (!p) notFound();
  return <div className="max-w-xl space-y-6"><Editor split={p} program /></div>;
}

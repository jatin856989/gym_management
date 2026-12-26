import { day } from "../../../../lib/format";
import { asGym } from "../../../../server/session";
import { Post } from "./post";
export default async function Reviews() {
  const d = await asGym("settings.write", async (tx) => ({ gym: (await tx.query("SELECT name FROM gyms")).rows[0].name as string, rows: (await tx.query("SELECT t.id, t.rating, t.body, t.publish_consent AS ok, t.created_at::date AS on, m.name FROM testimonials t JOIN members m ON m.id=t.member_id ORDER BY t.created_at DESC LIMIT 100")).rows }));
  return d.rows.length ? <ul className="grid gap-4 md:grid-cols-2">{d.rows.map((r) => <li key={r.id} className="card flex flex-col gap-3"><p className="num text-3xl text-yellow">{r.rating} / 5</p><p className="flex-1 text-lg">{r.body}</p><p className="text-sm text-dim">{r.name}, {day(r.on)}</p>{r.ok ? <Post gym={d.gym} name={r.name.split(" ")[0]} body={r.body} /> : <p className="text-sm text-dim">Private. This member didn&apos;t agree to a public post.</p>}</li>)}</ul> : <p className="card text-dim">No reviews yet. Members can write one from the Me tab in their app.</p>;
}

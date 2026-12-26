import Link from "next/link";
import { asGym } from "../../../server/session";
import { can } from "../../../server/auth";
import { Search } from "./search";
const SIZE = 20;
export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").slice(0, 80);
  const page = Math.min(Math.max(Math.trunc(Number(sp.page)) || 1, 1), 5000);
  const { rows, canAdd } = await asGym("members.read", async (tx, s) => ({
    canAdd: can(s.role, "members.write"),
    rows: (await tx.query("SELECT id, name, phone FROM members WHERE deleted_at IS NULL AND ($1 = '' OR name ILIKE $2 OR phone LIKE $2) ORDER BY created_at DESC, id LIMIT $3 OFFSET $4",
      [q, `%${q.replace(/[\\%_]/g, "\\$&")}%`, SIZE + 1, (page - 1) * SIZE])).rows }));
  const link = (p: number) => `/members?${new URLSearchParams({ ...(q && { q }), page: String(p) })}`;
  return <><div className="mb-4 flex items-center justify-between"><h1>Members</h1>{canAdd && <Link href="/members/new" className="btn">Add member</Link>}</div>
    <Search initial={q} />
    {rows.length ? <ul className="card mt-4 divide-y divide-line py-0">{rows.slice(0, SIZE).map((m) => <li key={m.id}><Link href={`/members/${m.id}`} className="flex justify-between gap-3 py-3"><span>{m.name}</span><span className="tabular-nums text-dim">{m.phone}</span></Link></li>)}</ul>
      : <p className="card mt-4 text-dim">{q ? `No members match "${q}".` : "No members yet. Add your first member to get started."}</p>}
    <div className="mt-4 flex justify-between">{page > 1 ? <Link href={link(page - 1)}>Previous</Link> : <span />}{rows.length > SIZE && <Link href={link(page + 1)}>Next</Link>}</div></>;
}

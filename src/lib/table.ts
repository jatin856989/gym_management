/** Reads CSV text, including quoted commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false; text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) { const c = text[i]!;
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
/** Values starting with = + - @ are quoted as text, so a spreadsheet never runs them as formulas. */
export const toCsv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map((v) => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
/** Accepts 2027-03-31, 31/03/2027 and 31-03-2027. Returns null if it isn't a real date. */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(+v) ? null : v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim(), a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), b = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s), p = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : null;
  if (!p) return null; const iso = `${p[0]}-${p[1]!.padStart(2, "0")}-${p[2]!.padStart(2, "0")}`, d = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(+d) && d.toISOString().startsWith(iso) ? iso : null;
}

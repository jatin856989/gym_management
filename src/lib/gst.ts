/** Prices are GST-inclusive, in paise. Same state: CGST + SGST. Different state: IGST. */
export function splitGst(totalPaise: number, ratePercent: number, sellerState: string, buyerState: string) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) throw new RangeError("totalPaise must be a non-negative integer");
  const interState = sellerState !== buyerState;
  const rate = Math.round(ratePercent * 100); // basis points, avoids float drift
  let tax = totalPaise - Math.round((totalPaise * 10000) / (10000 + rate));
  // CGST and SGST must be equal, so an odd paisa goes to the taxable value.
  if (!interState && tax % 2 === 1) tax -= 1;
  return {
    taxablePaise: totalPaise - tax,
    cgstPaise: interState ? 0 : tax / 2,
    sgstPaise: interState ? 0 : tax / 2,
    igstPaise: interState ? tax : 0,
    totalPaise,
  };
}

/** Indian financial year (April to March) for a YYYY-MM-DD gym-local date, e.g. "2026-27". */
export function financialYear(localDate: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(localDate);
  if (!m) throw new RangeError("expected YYYY-MM-DD");
  const start = Number(m[2]) >= 4 ? Number(m[1]) : Number(m[1]) - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** GST invoice numbers may be at most 16 characters. */
export function invoiceNumber(prefix: string, fy: string, n: number): string {
  const out = `${prefix}/${fy.slice(2)}/${String(n).padStart(4, "0")}`;
  if (out.length > 16) throw new RangeError("invoice number exceeds 16 characters");
  return out;
}

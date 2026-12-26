import { describe, expect, it } from "vitest";
import { financialYear, invoiceNumber, splitGst } from "../src/lib/gst";
import { checkinCode, verifyCheckinCode } from "../src/lib/checkin-code";

describe("GST", () => {
  it("splits same-state tax equally", () =>
    expect(splitGst(118000, 18, "27", "27")).toEqual({ taxablePaise: 100000, cgstPaise: 9000, sgstPaise: 9000, igstPaise: 0, totalPaise: 118000 }));
  it("uses IGST across states", () => expect(splitGst(118000, 18, "27", "29")).toMatchObject({ igstPaise: 18000, cgstPaise: 0 }));
  it("always adds up to the total", () => {
    for (let t = 0; t < 3000; t++) for (const s of ["27", "29"]) {
      const r = splitGst(t, 18, "27", s);
      expect(r.taxablePaise + r.cgstPaise + r.sgstPaise + r.igstPaise).toBe(t);
      expect(Number.isInteger(r.cgstPaise)).toBe(true);
    }
  });
  it("changes financial year on 1 April", () => {
    expect(financialYear("2026-03-31")).toBe("2025-26");
    expect(financialYear("2026-04-01")).toBe("2026-27");
    expect(financialYear("2099-04-01")).toBe("2099-00");
  });
  it("formats and limits invoice numbers", () => {
    expect(invoiceNumber("INV", "2026-27", 7)).toBe("INV/26-27/0007");
    expect(() => invoiceNumber("LONGPREFIX", "2026-27", 7)).toThrow();
  });
});

describe("check-in code", () => {
  const now = 1_800_000_000_000;
  const { code } = checkinCode("s", "g", now);
  it("accepts current and previous codes only", () => {
    expect(verifyCheckinCode("s", "g", code, now)).toBe(true);
    expect(verifyCheckinCode("s", "g", code, now + 30_000)).toBe(true);
    expect(verifyCheckinCode("s", "g", code, now + 60_000)).toBe(false);
    expect(verifyCheckinCode("s", "g", code, now - 30_000)).toBe(false);
  });
  it("rejects another gym and malformed codes", () => {
    expect(verifyCheckinCode("s", "other", code, now)).toBe(false);
    expect(verifyCheckinCode("s", "g", "junk", now)).toBe(false);
  });
});

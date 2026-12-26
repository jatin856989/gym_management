import { expect, it } from "vitest";
import { parseCsv, parseDate, toCsv } from "../src/lib/table";
it("reads quoted cells and Windows line endings", () => expect(parseCsv('\uFEFFName,Note\r\n"Rao, A","said ""hi""\nthere"\r\n\r\nB,\r\n')).toEqual([["Name", "Note"], ["Rao, A", 'said "hi"\nthere'], ["B", ""]]));
it("stops spreadsheet formulas in exports", () => expect(toCsv([["=1+1", -5, "a,b"]])).toBe("\uFEFF'=1+1,-5,\"a,b\""));
it("reads Indian dates and rejects impossible ones", () => { expect(parseDate("31/03/2027")).toBe("2027-03-31"); expect(parseDate("2027-3-1")).toBe("2027-03-01"); expect(parseDate("31/02/2027")).toBeNull(); expect(parseDate("")).toBeNull(); });

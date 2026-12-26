import { expect, it } from "vitest";
import { checkTotp, totp } from "../src/lib/totp";
const S = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238 test secret
it("matches the RFC 6238 examples", () => { expect(totp(S, Math.floor(59 / 30))).toBe("287082"); expect(totp(S, Math.floor(1111111109 / 30))).toBe("081804"); expect(totp(S, Math.floor(2000000000 / 30))).toBe("279037"); });
it("allows one step of clock drift, no more", () => { const now = 1_800_000_000_000, c = totp(S, now / 30_000); expect(checkTotp(S, c, now + 30_000)).toBe(true); expect(checkTotp(S, c, now + 90_000)).toBe(false); });

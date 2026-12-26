import QRCode from "qrcode";
import { checkinCode } from "../../../lib/checkin-code";
import { env } from "../../../lib/env";
import { withGym } from "../../../lib/db";
import { can } from "../../../server/auth";
import { currentSession } from "../../../server/session";
export async function GET() {
  const s = await currentSession();
  if (!s?.gymId) return Response.json({ error: "Please log in." }, { status: 401 });
  if (!can(s.role, "checkin.write")) return Response.json({ error: "You don't have access to this." }, { status: 403 });
  const gymId = s.gymId;
  const secret = await withGym(gymId, async (tx) => (await tx.query("SELECT checkin_secret FROM gyms")).rows[0].checkin_secret as string);
  const { code, expiresAt } = checkinCode(secret, gymId);
  const svg = await QRCode.toString(`${env().APP_URL}/c?code=${code}`, { type: "svg", margin: 1 });
  return Response.json({ image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, msLeft: expiresAt - Date.now() }, { headers: { "Cache-Control": "no-store" } });
}

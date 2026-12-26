import { whatsappWebhook } from "../../../../server/webhooks";
export function GET(req: Request) { const q = new URL(req.url).searchParams, t = process.env.WHATSAPP_VERIFY_TOKEN; return t && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === t ? new Response(q.get("hub.challenge"), { headers: { "Content-Type": "text/plain" } }) : new Response(null, { status: 403 }); }
export async function POST(req: Request) { return new Response(null, { status: await whatsappWebhook(await req.text(), req.headers.get("x-hub-signature-256")) }); }

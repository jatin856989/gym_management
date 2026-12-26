import { z } from "zod";
import { razorpayWebhook } from "../../../../../server/webhooks";
export async function POST(req: Request, { params }: { params: Promise<{ gym: string }> }) { const { gym } = await params; if (!z.uuid().safeParse(gym).success) return new Response(null, { status: 404 }); return new Response(null, { status: await razorpayWebhook(gym, await req.text(), req.headers.get("x-razorpay-signature")) }); }

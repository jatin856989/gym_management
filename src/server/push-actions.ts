"use server";
import { z } from "zod";
import { withGym } from "../lib/db";
import { AppError } from "./errors";
import { currentSession } from "./session";
// Only real browser push services, so the worker can't be pointed at an internal address.
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const sub = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(1000).refine((u) => HOSTS.test(new URL(u).hostname)), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
async function who() { const s = await currentSession(); if (!s?.gymId) throw new AppError("Please log in.", 401); return { gymId: s.gymId, userId: s.userId }; }
export async function savePush(input: unknown) { const s = await who(), d = sub.parse(input); await withGym(s.gymId, (tx) => tx.query("INSERT INTO push_subscriptions (gym_id,user_id,endpoint,p256dh,auth) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (endpoint) DO UPDATE SET user_id=$2, p256dh=$4, auth=$5", [s.gymId, s.userId, d.endpoint, d.keys.p256dh, d.keys.auth])); }
export async function removePush(endpoint: string) { const s = await who(); await withGym(s.gymId, (tx) => tx.query("DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2", [z.string().parse(endpoint), s.userId])); }

import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url(),
  DATABASE_URL: z.string().min(1),
  SYSTEM_DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/, "must be 32 bytes in hex"),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  OPENWA_OTP_URL: z.string().optional(),
  OPENWA_OTP_API_KEY: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
}).refine((e) => e.NODE_ENV !== "production" || e.REDIS_URL, { message: "REDIS_URL is required in production", path: ["REDIS_URL"] });

let cached: z.infer<typeof schema> | undefined;
/** Validated on first use, so `next build` does not need secrets. */
export function env() {
  return (cached ??= schema.parse(process.env));
}

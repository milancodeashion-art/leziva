import { z } from "zod";

/**
 * Server-only environment validation. Call getServerEnv() inside handlers
 * (process.env is only populated at request time on the edge runtime).
 * Integration keys are optional until their phase ships; services must
 * call requireEnv() before use so missing config fails loudly.
 */
const schema = z.object({
  RAZORPAY_KEY_ID: z.string().min(1).optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  VELOCITY_API_BASE_URL: z.string().url().optional(),
  VELOCITY_USERNAME: z.string().min(1).optional(),
  VELOCITY_PASSWORD: z.string().min(1).optional(),
  EMAIL_FROM_ADDRESS: z.string().email().optional(),
});

export type ServerEnv = z.infer<typeof schema>;

export function getServerEnv(): ServerEnv {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid server environment: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  }
  return parsed.data;
}

export function requireEnv<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const value = getServerEnv()[key];
  if (value === undefined || value === null || value === "") {
    throw new Error(`Missing required environment variable: ${String(key)}`);
  }
  return value as NonNullable<ServerEnv[K]>;
}

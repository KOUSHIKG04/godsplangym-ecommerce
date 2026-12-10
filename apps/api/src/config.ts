import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);
const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  /** The store_api login (see supabase/migrations), or postgres locally. */
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL"),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DATABASE_SSL: z.enum(["require", "disable"]).default("require"),
  /** Off for Supabase's transaction pooler (port 6543), which cannot keep named statements. */
  DATABASE_PREPARE: flag,
  /** The web app's address. Cookie-authenticated writes must come from it. */
  WEB_ORIGIN: z.url().transform((value) => value.replace(/\/$/, "")),
  /** Signs the log-in cookie. Changing it logs everyone out. */
  SESSION_SECRET: z.string().min(32, "must be a random string of 32+ characters"),
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional.refine((v) => !v || v.length >= 8, "must be 8+ characters"),
  /** Product photos uploaded from the admin page go to Supabase Storage. Both, or neither. */
  SUPABASE_URL: optional,
  SUPABASE_SECRET_KEY: optional,
  RAZORPAY_KEY_ID: optional.refine(
    (v) => !v || /^rzp_(test|live)_[A-Za-z0-9]{8,32}$/.test(v),
    "must look like rzp_test_... or rzp_live_...",
  ),
  RAZORPAY_KEY_SECRET: optional,
  /** Number of proxies in front of the API whose X-Forwarded-For entries can be trusted. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

export type Config = z.output<typeof schema>;

export class ConfigError extends Error {}

/** Reports every problem at once, and never echoes a value because it may be a secret. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join(".") || "env"}: ${i.message}`);
    throw new ConfigError(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  const config = result.data;
  if (Boolean(config.RAZORPAY_KEY_ID) !== Boolean(config.RAZORPAY_KEY_SECRET)) {
    throw new ConfigError("Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither");
  }
  if (Boolean(config.SUPABASE_URL) !== Boolean(config.SUPABASE_SECRET_KEY)) {
    throw new ConfigError("Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or neither");
  }
  if (config.NODE_ENV === "production" && !config.WEB_ORIGIN.startsWith("https:")) {
    throw new ConfigError("WEB_ORIGIN must use https in production");
  }
  return config;
}

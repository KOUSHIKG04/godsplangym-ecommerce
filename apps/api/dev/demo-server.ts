/**
 * Runs the real API with the starter catalogue and no external services: no Supabase, no Docker.
 * Data lives in memory and disappears on exit.
 */
import { randomBytes } from "node:crypto";
import { loadConfig } from "../src/config.ts";
import { createLogger } from "../src/lib/logger.ts";
import { createGateway } from "../src/lib/razorpay.ts";
import { memoryStorage } from "../src/lib/storage.ts";
import { startServer } from "../src/server.ts";
import { starterStore } from "../scripts/import-store.ts";
import { startLocalStack } from "./local-stack.ts";

export const DEMO_ADMIN = { email: "admin@store.test", password: "demo-admin-pass" };

if (process.env.NODE_ENV === "production") {
  console.error("The demo server has a fixed admin password and must not run in production.");
  process.exit(1);
}

const config = loadConfig({
  NODE_ENV: "development",
  // Loopback only: the fixed demo password must not be reachable from the network.
  HOST: "127.0.0.1",
  PORT: process.env.PORT ?? "4000",
  LOG_LEVEL: "warn",
  DATABASE_URL: "postgres://in-process/demo",
  WEB_ORIGIN: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  ADMIN_EMAIL: DEMO_ADMIN.email,
  ADMIN_PASSWORD: DEMO_ADMIN.password,
  // Optional, from the environment, to try checkout against Razorpay's test mode.
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
});

const stack = await startLocalStack({ seed: starterStore() });
const log = createLogger(config.LOG_LEVEL);
startServer({
  config,
  log,
  sql: stack.sql,
  gateway: createGateway(config, log),
  files: memoryStorage(),
});

console.log(`
Demo API on http://127.0.0.1:${config.PORT} (in-memory starter catalogue)
Start the web app in another terminal:  bun run dev:web

  Shop   ${config.WEB_ORIGIN}
  Admin  ${config.WEB_ORIGIN}/account   ${DEMO_ADMIN.email} / ${DEMO_ADMIN.password}
  Online payment: ${config.RAZORPAY_KEY_ID ? "Razorpay test keys from the environment" : "off (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)"}
`);

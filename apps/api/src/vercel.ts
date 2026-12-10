// Vercel entry: the same Hono app as src/index.ts, run as one serverless function instead of
// Bun.serve. `bun run build:vercel` bundles it into api/index.js for Vercel's Node.js runtime.
import { handle } from "hono/vercel";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import type { Deps } from "./context.ts";
import { createDb } from "./lib/db.ts";
import { createLogger, errorFields } from "./lib/logger.ts";
import { createGateway } from "./lib/razorpay.ts";
import { supabaseStorage } from "./lib/storage.ts";
import { ensureAdmin } from "./services/auth.ts";
import { expireUnpaid } from "./services/orders.ts";

const MINUTE_MS = 60 * 1000;

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const deps: Deps = {
  config,
  log,
  sql: createDb(config),
  gateway: createGateway(config, log),
  files: supabaseStorage(config),
};
const app = createApp(deps);

const adminReady = ensureAdmin(deps).catch((error: unknown) =>
  log.error("admin setup failed", errorFields(error)),
);

// There is no long-running timer here, so unpaid orders are expired at most once a minute,
// on the next request that arrives.
let lastExpiry = 0;
async function expireIfDue() {
  if (Date.now() - lastExpiry < MINUTE_MS) return;
  lastExpiry = Date.now();
  await expireUnpaid(deps).catch((error: unknown) =>
    log.warn("expiring unpaid orders failed", errorFields(error)),
  );
}

const handler = handle(app);
const serve = async (request: Request) => {
  await adminReady;
  await expireIfDue();
  return handler(request);
};

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;

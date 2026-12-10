import { ConfigError, loadConfig, type Config } from "./config.ts";
import { createApp } from "./app.ts";
import type { Deps } from "./context.ts";
import { createDb } from "./lib/db.ts";
import { createLogger, errorFields } from "./lib/logger.ts";
import { createGateway } from "./lib/razorpay.ts";
import { supabaseStorage } from "./lib/storage.ts";
import { ensureAdmin } from "./services/auth.ts";
import { expireUnpaid } from "./services/orders.ts";

type Env = Record<string, string | undefined>;
type Api = { app: ReturnType<typeof createApp>; deps: Deps };

/** Connections unused for this long may have died while the host had the function paused. */
const STALE_AFTER_MS = 30_000;
const MINUTE_MS = 60_000;

const notReady = () =>
  Response.json(
    {
      error: {
        code: "not_configured",
        message: "The store is not set up yet.",
        requestId: crypto.randomUUID(),
      },
    },
    { status: 503, headers: { "cache-control": "no-store" } },
  );

function connect(config: Config): Deps {
  const log = createLogger(config.LOG_LEVEL);
  return {
    config,
    log,
    sql: createDb(config),
    gateway: createGateway(config, log),
    files: supabaseStorage(config),
  };
}

/**
 * The same API without a server of its own, for hosts that call a function per request (the web
 * app's app/api routes on Vercel). Settings are read on the first request, never at build time.
 * With no long-running timer, unpaid orders are expired at most once a minute, on a request.
 */
export function createServerless(env: Env) {
  let api: Api | undefined;
  let adminReady: Promise<void> | undefined;
  let active = 0;
  let lastUsed = Date.now();
  let lastExpiry = 0;

  const build = (deps: Deps): Api => (api = { deps, app: createApp(deps) });

  /** Swaps in new connections. Work already running on the old ones is left to finish. */
  const replace = (stale: Api): Api => {
    if (api !== stale) return api ?? stale;
    const fresh = build({ ...stale.deps, sql: createDb(stale.deps.config) });
    void stale.deps.sql.end({ timeout: 15 }).catch(() => undefined);
    return fresh;
  };

  const start = (): Api | null => {
    if (api) return active === 0 && Date.now() - lastUsed > STALE_AFTER_MS ? replace(api) : api;
    try {
      const ready = build(connect(loadConfig(env)));
      const { log } = ready.deps;
      adminReady = ensureAdmin(ready.deps).catch((error: unknown) =>
        log.error("admin setup failed", errorFields(error)),
      );
      return ready;
    } catch (error) {
      if (!(error instanceof ConfigError)) throw error;
      // Names the settings at fault, and never their values.
      createLogger("error").error("not configured", { detail: error.message });
      return null;
    }
  };

  async function expireIfDue({ deps }: Api) {
    if (Date.now() - lastExpiry < MINUTE_MS) return;
    lastExpiry = Date.now();
    await expireUnpaid(deps).catch((error: unknown) =>
      deps.log.warn("expiring unpaid orders failed", errorFields(error)),
    );
  }

  return {
    async handle(request: Request): Promise<Response> {
      const ready = start();
      if (!ready) return notReady();
      active += 1;
      try {
        await adminReady;
        await expireIfDue(ready);
        // Vercel overwrites this header, so a caller cannot choose it. Elsewhere it is not trusted.
        const ip = env.VERCEL ? (request.headers.get("x-real-ip") ?? undefined) : undefined;
        const response = await ready.app.fetch(request, { ip });
        // Whatever was stuck must not hold up the next request too.
        if (response.status === 504) replace(ready);
        return response;
      } finally {
        active -= 1;
        lastUsed = Date.now();
      }
    },
  };
}

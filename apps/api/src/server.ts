import { createApp } from "./app.ts";
import type { Deps } from "./context.ts";
import { errorFields } from "./lib/logger.ts";
import { ensureAdmin } from "./services/auth.ts";
import { expireUnpaid } from "./services/orders.ts";

const MINUTE_MS = 60 * 1000;

/** Starts HTTP and the minute-by-minute expiry of unpaid orders. The returned function shuts down. */
export function startServer(deps: Deps) {
  const { config, log, sql } = deps;
  const app = createApp(deps);
  const server = Bun.serve({
    port: config.PORT,
    hostname: config.HOST,
    idleTimeout: 30,
    fetch: (request, self) => app.fetch(request, { ip: self.requestIP(request)?.address }),
  });
  void ensureAdmin(deps).catch((error: unknown) =>
    log.error("admin setup failed", errorFields(error)),
  );
  const expire = () =>
    void expireUnpaid(deps).catch((error: unknown) =>
      log.warn("expiring unpaid orders failed", errorFields(error)),
    );
  expire();
  const timer = setInterval(expire, MINUTE_MS);
  log.info("listening", { port: server.port, env: config.NODE_ENV });

  return async () => {
    clearInterval(timer);
    await server.stop();
    await sql.end({ timeout: 5 });
  };
}

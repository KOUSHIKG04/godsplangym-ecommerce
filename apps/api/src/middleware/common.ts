import { createMiddleware } from "hono/factory";
import type { AppEnv, Deps } from "../context.ts";
import { forbidden, tooMany } from "../lib/errors.ts";
import { MemoryLimiter } from "../lib/rate-limit.ts";

/**
 * With N trusted proxies in front, the Nth X-Forwarded-For entry from the right was written by a
 * proxy we control. Anything further left can be forged by the caller.
 */
export function resolveIp(forwarded: string | undefined, socketIp: string, hops: number): string {
  if (hops === 0 || !forwarded) return socketIp;
  const chain = forwarded.split(",").map((part) => part.trim());
  return chain.at(-hops) || socketIp;
}

export const requestContext = ({ config, log }: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const started = performance.now();
    const requestId = crypto.randomUUID();
    c.set("requestId", requestId);
    c.set(
      "ip",
      resolveIp(c.req.header("x-forwarded-for"), c.env?.ip ?? "unknown", config.TRUST_PROXY_HOPS),
    );
    c.set("user", null);
    await next();
    c.header("x-request-id", requestId);
    // Orders and accounts are personal; only routes that opt in (the catalogue) may be cached.
    if (!c.res.headers.has("cache-control")) c.header("cache-control", "no-store");
    log.info("request", {
      requestId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - started),
    });
  });

export const globalLimit = () => {
  const limiter = new MemoryLimiter(1200, 60_000);
  return createMiddleware<AppEnv>(async (c, next) => {
    const wait = limiter.take(c.get("ip"));
    if (wait > 0) throw tooMany(wait);
    await next();
  });
};

/** Cookie-authenticated writes must come from our own pages. */
export const sameOriginWrites = ({ config }: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origin = c.req.header("origin");
      if (!origin || origin !== config.WEB_ORIGIN) {
        throw forbidden("This request did not come from the store.");
      }
    }
    await next();
  });

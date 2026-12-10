import type { ApiErrorBody } from "@gods-plan/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { timeout } from "hono/timeout";
import type { AppEnv, Deps } from "./context.ts";
import { AppError, fromDatabaseError, notFound } from "./lib/errors.ts";
import { errorFields } from "./lib/logger.ts";
import { globalLimit, requestContext, sameOriginWrites } from "./middleware/common.ts";
import { loadUser } from "./middleware/session.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes, meRoutes } from "./routes/auth.ts";
import { catalogRoutes } from "./routes/catalog.ts";
import { marketingRoutes } from "./routes/marketing.ts";
import { orderRoutes } from "./routes/orders.ts";
import { uploadRoutes } from "./routes/uploads.ts";

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  if (error instanceof HTTPException) {
    return error.status === 504
      ? new AppError(504, "timeout", "That took too long. Please try again.")
      : new AppError(error.status, "bad_request", "The request could not be processed.");
  }
  return fromDatabaseError(error);
}

const SMALL_BODY = bodyLimit({
  maxSize: 64 * 1024,
  onError: () => {
    throw new AppError(413, "too_large", "The request is too large.");
  },
});

export function createApp(deps: Deps) {
  const app = new Hono<AppEnv>();

  app.use(requestContext(deps));
  app.use(secureHeaders({ crossOriginResourcePolicy: "same-site" }));

  app.get("/", (c) => c.json({ ok: true, service: "gods-plan-api" }));
  app.get("/api/health", (c) => c.json({ ok: true, service: "gods-plan-api" }));
  app.route("/uploads", uploadRoutes(deps));

  app.use("/api/*", globalLimit(), timeout(15_000), sameOriginWrites(deps), loadUser(deps));
  // Photo uploads set their own, larger limit.
  app.use("/api/*", async (c, next) =>
    c.req.path === "/api/admin/upload" ? next() : SMALL_BODY(c, next),
  );

  app.route("/api", catalogRoutes(deps));
  app.route("/api", orderRoutes(deps));
  app.route("/api", marketingRoutes(deps));
  app.route("/api/auth", authRoutes(deps));
  app.route("/api/me", meRoutes(deps));
  app.route("/api/admin", adminRoutes(deps));

  app.notFound(() => {
    throw notFound("Page");
  });
  app.onError((error, c) => {
    const requestId = c.get("requestId");
    const known = toAppError(error);
    if (!known || known.status >= 500)
      deps.log.error("request failed", { requestId, ...errorFields(error) });
    const body: ApiErrorBody = {
      error: {
        code: known?.code ?? "internal",
        message: known?.message ?? "Something went wrong. Please try again.",
        fields: known?.extra.fields,
        requestId,
      },
    };
    if (known?.extra.retryAfter) c.header("retry-after", String(known.extra.retryAfter));
    return c.json(body, known?.status ?? 500);
  });
  return app;
}

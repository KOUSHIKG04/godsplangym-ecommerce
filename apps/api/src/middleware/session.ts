import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { AppEnv, Deps, UserEnv } from "../context.ts";
import { forbidden, unauthorized } from "../lib/errors.ts";
import { readSession, SESSION_DAYS, signSession } from "../lib/session-token.ts";
import { findAccount, type Account } from "../repositories/accounts.ts";

const COOKIE = "gp_session";
const PATH = "/api";

const options = ({ config }: Deps) =>
  ({
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "Lax",
    path: PATH,
  }) as const;

/** The token lives only in an HttpOnly cookie; page scripts never see it. */
export async function setSession(c: Context, deps: Deps, account: Account): Promise<void> {
  const token = await signSession(deps.config.SESSION_SECRET, {
    sub: account.id,
    role: account.role,
  });
  setCookie(c, COOKIE, token, { ...options(deps), maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

export function clearSession(c: Context, deps: Deps): void {
  deleteCookie(c, COOKIE, options(deps));
}

/**
 * Reads the signed-in account, if any. The role comes from the database on every request, so
 * removing an admin takes effect at once.
 */
export const loadUser = (deps: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const id = await readSession(deps.config.SESSION_SECRET, getCookie(c, COOKIE));
    if (id) c.set("user", await findAccount(deps.sql, "id", id));
    await next();
  });

export const requireUser = createMiddleware<UserEnv>(async (c, next) => {
  if (!c.get("user")) throw unauthorized();
  await next();
});

export const requireAdmin = createMiddleware<UserEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user) throw unauthorized();
  if (user.role !== "admin") throw forbidden("Admins only.");
  await next();
});

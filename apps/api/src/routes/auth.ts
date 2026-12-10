import { loginSchema, profileSchema, registerSchema, wishlistSchema } from "@gods-plan/shared";
import { Hono } from "hono";
import type { AppEnv, Deps, UserEnv } from "../context.ts";
import { readBody } from "../lib/http.ts";
import { clearSession, requireUser, setSession } from "../middleware/session.ts";
import { publicUser, setWishlist } from "../repositories/accounts.ts";
import { listOrdersForAccount } from "../repositories/orders.ts";
import { login, register, updateProfile } from "../services/auth.ts";
import { orderView } from "../services/orders.ts";

export function authRoutes(deps: Deps) {
  const app = new Hono<AppEnv>();

  app.post("/register", async (c) => {
    const user = await register(deps, await readBody(c, registerSchema), c.get("ip"));
    await setSession(c, deps, user);
    return c.json({ user: publicUser(user) }, 201);
  });

  app.post("/login", async (c) => {
    const user = await login(deps, await readBody(c, loginSchema), c.get("ip"));
    await setSession(c, deps, user);
    return c.json({ user: publicUser(user) });
  });

  app.post("/logout", (c) => {
    clearSession(c, deps);
    return c.json({ ok: true });
  });

  app.get("/me", requireUser, (c) => c.json({ user: publicUser(c.get("user")!) }));

  return app;
}

/** The signed-in customer's own profile, wishlist and orders. */
export function meRoutes(deps: Deps) {
  const app = new Hono<UserEnv>();
  app.use(requireUser);

  app.patch("/", async (c) => {
    const user = await updateProfile(deps, c.get("user"), await readBody(c, profileSchema));
    return c.json({ user: publicUser(user) });
  });

  app.put("/wishlist", async (c) => {
    const { items } = await readBody(c, wishlistSchema);
    return c.json({ wishlist: await setWishlist(deps.sql, c.get("user").id, [...new Set(items)]) });
  });

  app.get("/orders", async (c) =>
    c.json((await listOrdersForAccount(deps.sql, c.get("user").id)).map(orderView)),
  );

  return app;
}

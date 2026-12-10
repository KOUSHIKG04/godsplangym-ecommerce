import { contactSchema, newsletterSchema } from "@gods-plan/shared";
import { Hono } from "hono";
import type { AppEnv, Deps } from "../context.ts";
import { newId } from "../lib/crypto.ts";
import { readBody } from "../lib/http.ts";
import { enforceLimit, LIMITS } from "../lib/rate-limit.ts";
import { addMessage, addSubscriber } from "../repositories/marketing.ts";

export function marketingRoutes({ sql }: Deps) {
  const app = new Hono<AppEnv>();

  app.post("/newsletter", async (c) => {
    await enforceLimit(sql, LIMITS.newsletter, c.get("ip"));
    const { email } = await readBody(c, newsletterSchema);
    await addSubscriber(sql, email);
    return c.json({
      ok: true,
      coupon: "GODSPLAN10",
      message: "You are on the plan! Use GODSPLAN10 for 10% off.",
    });
  });

  app.post("/contact", async (c) => {
    await enforceLimit(sql, LIMITS.contact, c.get("ip"));
    const message = await readBody(c, contactSchema);
    await addMessage(sql, { id: newId("m_"), ...message });
    return c.json({ ok: true }, 201);
  });

  return app;
}

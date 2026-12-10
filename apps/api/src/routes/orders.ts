import { checkoutSchema, quoteSchema, trackQuery, verifyPaymentSchema } from "@gods-plan/shared";
import { Hono, type Context } from "hono";
import type { AppEnv, Deps } from "../context.ts";
import { readBody, readParam, readQuery } from "../lib/http.ts";
import {
  cancelOrder,
  confirmPayment,
  placeOrder,
  priceCart,
  startPayment,
  trackOrder,
  viewOrder,
} from "../services/orders.ts";

/** A guest proves an order is theirs with the key they got when placing it. */
const orderKey = (c: Context) => (c.req.header("x-order-key") ?? "").slice(0, 64);

export function orderRoutes(deps: Deps) {
  const app = new Hono<AppEnv>();

  app.post("/cart/quote", async (c) =>
    c.json(await priceCart(deps, await readBody(c, quoteSchema))),
  );

  app.post("/orders", async (c) => {
    const placed = await placeOrder(
      deps,
      c.get("user"),
      await readBody(c, checkoutSchema),
      c.get("ip"),
    );
    return c.json(placed, 201);
  });

  app.post("/orders/:id/razorpay", async (c) =>
    c.json(await startPayment(deps, c.get("user"), orderKey(c), readParam(c, "id"), c.get("ip"))),
  );

  app.post("/orders/:id/verify-payment", async (c) => {
    const input = await readBody(c, verifyPaymentSchema);
    return c.json(
      await confirmPayment(deps, c.get("user"), orderKey(c), readParam(c, "id"), input),
    );
  });

  app.post("/orders/:id/cancel", async (c) =>
    c.json(await cancelOrder(deps, c.get("user"), orderKey(c), readParam(c, "id"))),
  );

  app.get("/orders/:id", async (c) =>
    c.json(await viewOrder(deps, c.get("user"), orderKey(c), readParam(c, "id"))),
  );

  app.get("/track", async (c) => {
    const { order, phone } = readQuery(c, trackQuery);
    return c.json(await trackOrder(deps, order, phone, c.get("ip")));
  });

  return app;
}

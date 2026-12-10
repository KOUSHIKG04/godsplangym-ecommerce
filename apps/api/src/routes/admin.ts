import { orderStatusSchema, productInputSchema, uploadSchema } from "@gods-plan/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Deps, UserEnv } from "../context.ts";
import { AppError } from "../lib/errors.ts";
import { readBody, readParam } from "../lib/http.ts";
import { requireAdmin } from "../middleware/session.ts";
import { listMessages, listSubscribers } from "../repositories/marketing.ts";
import {
  allOrders,
  allProducts,
  changeOrderStatus,
  createProduct,
  removeProduct,
  stats,
  updateProduct,
  uploadImage,
} from "../services/admin.ts";

export function adminRoutes(deps: Deps) {
  const app = new Hono<UserEnv>();
  app.use(requireAdmin);

  app.get("/stats", async (c) => c.json(await stats(deps)));
  app.get("/orders", async (c) => c.json(await allOrders(deps)));
  app.patch("/orders/:id", async (c) => {
    const { status } = await readBody(c, orderStatusSchema);
    return c.json(await changeOrderStatus(deps, readParam(c, "id"), status));
  });

  app.get("/products", async (c) => c.json(await allProducts(deps)));
  app.post("/products", async (c) =>
    c.json(await createProduct(deps, await readBody(c, productInputSchema)), 201),
  );
  app.put("/products/:id", async (c) =>
    c.json(await updateProduct(deps, readParam(c, "id"), await readBody(c, productInputSchema))),
  );
  app.delete("/products/:id", async (c) => {
    await removeProduct(deps, readParam(c, "id"));
    return c.json({ ok: true });
  });

  app.post(
    "/upload",
    bodyLimit({
      maxSize: 6 * 1024 * 1024,
      onError: () => {
        throw new AppError(413, "too_large", "Image must be under 4 MB.");
      },
    }),
    async (c) => c.json(await uploadImage(deps, (await readBody(c, uploadSchema)).dataUrl), 201),
  );

  app.get("/subscribers", async (c) => c.json(await listSubscribers(deps.sql)));
  app.get("/messages", async (c) => c.json(await listMessages(deps.sql)));

  return app;
}

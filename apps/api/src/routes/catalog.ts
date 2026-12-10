import { productListQuery, reviewSchema } from "@gods-plan/shared";
import { Hono } from "hono";
import type { AppEnv, Deps } from "../context.ts";
import { readBody, readParam, readQuery } from "../lib/http.ts";
import { requireUser } from "../middleware/session.ts";
import {
  addReview,
  categoriesWithCounts,
  productDetail,
  searchProducts,
} from "../services/catalog.ts";

/** The catalogue is the same for everyone, so browsers and CDNs may keep it briefly. */
const PUBLIC_CACHE = "public, max-age=30, stale-while-revalidate=300";

export function catalogRoutes(deps: Deps) {
  const app = new Hono<AppEnv>();

  app.get("/categories", async (c) => {
    c.header("cache-control", PUBLIC_CACHE);
    return c.json(await categoriesWithCounts(deps));
  });

  app.get("/products", async (c) => {
    c.header("cache-control", PUBLIC_CACHE);
    return c.json(await searchProducts(deps, readQuery(c, productListQuery)));
  });

  app.get("/products/:slug", async (c) => {
    const detail = await productDetail(deps, readParam(c, "slug"));
    c.header("cache-control", PUBLIC_CACHE);
    return c.json(detail);
  });

  app.post("/products/:slug/reviews", requireUser, async (c) => {
    const review = await addReview(
      deps,
      c.get("user")!,
      readParam(c, "slug"),
      await readBody(c, reviewSchema),
    );
    return c.json(review, 201);
  });

  return app;
}

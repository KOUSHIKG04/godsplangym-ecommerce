import type {
  Category,
  Product,
  ProductView,
  Review,
  productListQuery,
  reviewSchema,
} from "@gods-plan/shared";
import type { output } from "zod";
import type { Deps } from "../context.ts";
import { newId } from "../lib/crypto.ts";
import { notFound } from "../lib/errors.ts";
import { enforceLimit, LIMITS } from "../lib/rate-limit.ts";
import type { Account } from "../repositories/accounts.ts";
import {
  getProduct,
  hasPurchased,
  insertReview,
  listCategories,
  listProducts,
  listReviews,
  ratingStats,
  type RatingStats,
} from "../repositories/catalog.ts";

/** Adds rating, review count, lowest price and stock flag. */
export function productView(p: Product, stats: Map<string, RatingStats>): ProductView {
  const s = stats.get(p.id);
  let minPrice = Infinity;
  let inStock = false;
  for (const v of p.variants) {
    if (v.price < minPrice) minPrice = v.price;
    if (v.stock > 0) inStock = true;
  }
  return { ...p, rating: s?.rating ?? 0, reviewCount: s?.reviewCount ?? 0, minPrice, inStock };
}

export async function categoriesWithCounts({ sql }: Deps): Promise<Category[]> {
  const [categories, products] = await Promise.all([listCategories(sql), listProducts(sql)]);
  return categories.map((c) => ({
    ...c,
    count: products.filter((p) => p.category === c.id).length,
  }));
}

export async function searchProducts({ sql }: Deps, query: output<typeof productListQuery>) {
  const [products, stats] = await Promise.all([listProducts(sql), ratingStats(sql)]);
  let list = products.map((p) => productView(p, stats));
  const { category, brand, tag, q, min, max } = query;
  if (category) list = list.filter((p) => p.category === category);
  if (brand) list = list.filter((p) => p.brand === brand);
  if (tag) list = list.filter((p) => p.tags?.includes(tag));
  if (q) {
    const needle = q.toLowerCase();
    list = list.filter((p) =>
      [p.name, p.brand, p.category, p.flavor, p.description]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }
  if (min !== undefined) list = list.filter((p) => p.variants.some((v) => v.price >= min));
  if (max !== undefined) list = list.filter((p) => p.variants.some((v) => v.price <= max));
  return { products: list, brands: [...new Set(products.map((p) => p.brand))], sort: query.sort };
}

export async function productDetail({ sql }: Deps, slug: string) {
  const product = await getProduct(sql, slug);
  if (!product) throw notFound("Product");
  const [reviews, products, stats] = await Promise.all([
    listReviews(sql, product.id),
    listProducts(sql),
    ratingStats(sql),
  ]);
  const related = products.filter((x) => x.id !== product.id).map((x) => productView(x, stats));
  return { product: productView(product, stats), reviews, related };
}

export async function addReview(
  { sql }: Deps,
  user: Account,
  slug: string,
  input: output<typeof reviewSchema>,
): Promise<Review> {
  await enforceLimit(sql, LIMITS.review, user.id);
  const product = await getProduct(sql, slug, { activeOnly: false });
  if (!product) throw notFound("Product");
  return insertReview(sql, {
    id: newId("r_"),
    productId: product.id,
    userId: user.id,
    name: user.name,
    city: input.city,
    rating: input.rating,
    text: input.text,
    verified: await hasPurchased(sql, user.id, product.id),
  });
}

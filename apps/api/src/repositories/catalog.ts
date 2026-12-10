import type { Category, Coupon, Product, Review } from "@gods-plan/shared";
import { json, type Db } from "../lib/db.ts";

export interface RatingStats {
  rating: number;
  reviewCount: number;
}

type ProductRow = Omit<Product, "category"> & {
  categoryId: string;
  thumb: string | null;
  heroColor: string | null;
};

const orUndef = (value: string | null | undefined) => value || undefined;

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  brand: r.brand,
  category: r.categoryId,
  image: r.image,
  thumb: orUndef(r.thumb),
  heroColor: orUndef(r.heroColor),
  headline: r.headline,
  flavor: orUndef(r.flavor),
  tags: r.tags,
  badge: orUndef(r.badge),
  description: orUndef(r.description),
  highlights: r.highlights,
  nutrition: r.nutrition,
  howToUse: orUndef(r.howToUse),
  variants: r.variants,
  active: r.active,
  createdAt: r.createdAt,
});

const productQuery = (db: Db, where: ReturnType<Db>) => db<ProductRow[]>`
  select p.*,
         coalesce((select json_agg(json_build_object('id', v.id, 'label', v.label, 'price', v.price,
                                                     'mrp', v.mrp, 'stock', v.stock) order by v.sort)
                     from product_variants v where v.product_id = p.id), '[]') as variants
    from products p
   where ${where}
   order by p.created_at, p.id`;

/** Products in catalogue order (oldest first). */
export async function listProducts(db: Db, { activeOnly = true } = {}): Promise<Product[]> {
  const rows = await productQuery(db, activeOnly ? db`p.active` : db`true`);
  return rows.map(toProduct);
}

/** By slug or id. */
export async function getProduct(
  db: Db,
  slugOrId: string,
  { activeOnly = true } = {},
): Promise<Product | null> {
  const rows = await productQuery(
    db,
    db`(p.slug = ${slugOrId} or p.id = ${slugOrId}) ${activeOnly ? db`and p.active` : db``}`,
  );
  // A slug match wins over an id match, as before.
  const row = rows.find((r) => r.slug === slugOrId) ?? rows[0];
  return row ? toProduct(row) : null;
}

export async function slugTaken(db: Db, slug: string): Promise<boolean> {
  return (await db`select 1 from products where slug = ${slug}`).length > 0;
}

export async function categoryExists(db: Db, id: string): Promise<boolean> {
  return (await db`select 1 from categories where id = ${id}`).length > 0;
}

export async function ratingStats(db: Db): Promise<Map<string, RatingStats>> {
  const rows = await db<{ productId: string; rating: number; reviewCount: number }[]>`
    select product_id, rating, review_count from product_rating_stats`;
  return new Map(rows.map((r) => [r.productId, { rating: r.rating, reviewCount: r.reviewCount }]));
}

export async function listCategories(db: Db): Promise<Category[]> {
  return db<Category[]>`select id, name, tagline from categories order by sort`;
}

export type SaveProduct = Product & { active: boolean };

/** Saves a product and its sizes in one transaction (the save_product SQL function). */
export async function saveProduct(db: Db, p: SaveProduct): Promise<void> {
  const product = {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category_id: p.category,
    image: p.image,
    thumb: p.thumb ?? null,
    hero_color: p.heroColor ?? null,
    headline: p.headline ?? [],
    flavor: p.flavor ?? "",
    tags: p.tags ?? [],
    badge: p.badge ?? "",
    description: p.description ?? "",
    highlights: p.highlights ?? [],
    nutrition: p.nutrition ?? [],
    how_to_use: p.howToUse ?? "",
    active: p.active,
  };
  await db`select save_product(${json(db, product)}, ${json(db, p.variants)})`;
}

export async function hideProduct(db: Db, id: string): Promise<void> {
  await db`update products set active = false where id = ${id}`;
}

// ---------- reviews ----------
type ReviewRow = Omit<Review, "userId" | "text"> & { accountId: string | null; body: string };

const toReview = (r: ReviewRow): Review => ({
  id: r.id,
  productId: r.productId,
  ...(r.accountId ? { userId: r.accountId } : {}),
  name: r.name,
  city: r.city,
  rating: r.rating,
  text: r.body,
  verified: r.verified,
  createdAt: r.createdAt,
});

export async function listReviews(db: Db, productId: string): Promise<Review[]> {
  const rows = await db<ReviewRow[]>`
    select * from reviews where product_id = ${productId} order by created_at desc`;
  return rows.map(toReview);
}

export async function insertReview(db: Db, r: Omit<Review, "createdAt">): Promise<Review> {
  const rows = await db<ReviewRow[]>`
    insert into reviews (id, product_id, account_id, name, city, rating, body, verified)
    values (${r.id}, ${r.productId}, ${r.userId ?? null}, ${r.name}, ${r.city}, ${r.rating},
            ${r.text}, ${r.verified})
    returning *`;
  return toReview(rows[0]!);
}

/** True when the account has a non-cancelled order containing the product ("verified buyer"). */
export async function hasPurchased(db: Db, accountId: string, productId: string): Promise<boolean> {
  const rows = await db`
    select 1 from order_items i join orders o on o.id = i.order_id
     where i.product_id = ${productId} and o.account_id = ${accountId} and o.status <> 'cancelled'
     limit 1`;
  return rows.length > 0;
}

// ---------- coupons ----------
export async function listCoupons(db: Db): Promise<Coupon[]> {
  const rows = await db<(Omit<Coupon, "maxDiscount"> & { maxDiscount: number | null })[]>`
    select code, type, value, min_subtotal, max_discount, description from coupons where active`;
  return rows.map(({ maxDiscount, ...c }) => ({
    ...c,
    ...(maxDiscount != null ? { maxDiscount } : {}),
  }));
}

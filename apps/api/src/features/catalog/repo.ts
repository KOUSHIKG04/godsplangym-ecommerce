// Catalogue, review and coupon reads/writes against Supabase.
import { must, sb } from '../../db.ts';
import type { Category, Coupon, Product, ProductVariant, Review } from '../../types.ts';

const PRODUCT_SELECT = '*, product_variants(id, label, price, mrp, stock, sort)';

interface VariantRow extends ProductVariant { sort: number }
interface ProductRow {
  id: string; slug: string; name: string; brand: string; category_id: string;
  image: string; thumb: string | null; hero_color: string | null; headline: string[];
  flavor: string; tags: string[]; badge: string; description: string;
  highlights: string[][]; nutrition: string[][]; how_to_use: string;
  active: boolean; created_at: string; product_variants: VariantRow[];
}

const orUndef = (s: string | null | undefined): string | undefined => (s ? s : undefined);

export function toProduct(r: ProductRow): Product {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    category: r.category_id,
    image: r.image,
    thumb: orUndef(r.thumb),
    heroColor: orUndef(r.hero_color),
    headline: r.headline,
    flavor: orUndef(r.flavor),
    tags: r.tags,
    badge: orUndef(r.badge),
    description: orUndef(r.description),
    highlights: r.highlights,
    nutrition: r.nutrition,
    howToUse: orUndef(r.how_to_use),
    variants: [...(r.product_variants || [])]
      .sort((a, b) => a.sort - b.sort)
      .map(({ id, label, price, mrp, stock }) => ({ id, label, price, mrp, stock })),
    active: r.active,
    createdAt: r.created_at,
  };
}

/** Products in catalogue order (oldest first). */
export async function listProducts(opts: { activeOnly?: boolean } = {}): Promise<Product[]> {
  let q = sb().from('products').select(PRODUCT_SELECT).order('created_at').order('id');
  if (opts.activeOnly !== false) q = q.eq('active', true);
  return (must(await q) as ProductRow[]).map(toProduct);
}

export async function getProduct(slugOrId: string, opts: { activeOnly?: boolean } = {}): Promise<Product | null> {
  // Two exact lookups instead of an or() filter, so the value is never parsed as filter syntax.
  for (const col of ['slug', 'id']) {
    let q = sb().from('products').select(PRODUCT_SELECT).eq(col, slugOrId);
    if (opts.activeOnly !== false) q = q.eq('active', true);
    const row = must(await q.maybeSingle()) as ProductRow | null;
    if (row) return toProduct(row);
  }
  return null;
}

export async function slugTaken(slug: string): Promise<boolean> {
  const { count } = await sb().from('products').select('id', { count: 'exact', head: true }).eq('slug', slug);
  return (count ?? 0) > 0;
}

export interface RatingStats { rating: number; reviewCount: number }

export async function ratingStats(): Promise<Map<string, RatingStats>> {
  const rows = must(await sb().from('product_rating_stats').select('product_id, rating, review_count')) as
    { product_id: string; rating: number; review_count: number }[];
  return new Map(rows.map((r) => [r.product_id, { rating: r.rating, reviewCount: r.review_count }]));
}

export async function listCategories(): Promise<Category[]> {
  const rows = must(await sb().from('categories').select('id, name, tagline').order('sort')) as Category[];
  return rows;
}

export async function categoryExists(id: string): Promise<boolean> {
  const { count } = await sb().from('categories').select('id', { count: 'exact', head: true }).eq('id', id);
  return (count ?? 0) > 0;
}

// ---------- reviews ----------
interface ReviewRow {
  id: string; product_id: string; account_id: string | null; name: string; city: string;
  rating: number; body: string; verified: boolean; created_at: string;
}

const toReview = (r: ReviewRow): Review => ({
  id: r.id,
  productId: r.product_id,
  ...(r.account_id ? { userId: r.account_id } : {}),
  name: r.name,
  city: r.city,
  rating: r.rating,
  text: r.body,
  verified: r.verified,
  createdAt: r.created_at,
});

export async function listReviews(productId: string): Promise<Review[]> {
  const rows = must(await sb().from('reviews').select('*').eq('product_id', productId).order('created_at', { ascending: false })) as ReviewRow[];
  return rows.map(toReview);
}

export async function insertReview(r: Review): Promise<Review> {
  const row = must(await sb().from('reviews').insert({
    id: r.id,
    product_id: r.productId,
    account_id: r.userId ?? null,
    name: r.name,
    city: r.city,
    rating: r.rating,
    body: r.text,
    verified: r.verified,
  }).select('*').single()) as ReviewRow;
  return toReview(row);
}

/** True when the account has a non-cancelled order containing the product ("verified buyer"). */
export async function hasPurchased(accountId: string, productId: string): Promise<boolean> {
  const rows = must(await sb()
    .from('order_items')
    .select('order_id, orders!inner(account_id, status)')
    .eq('product_id', productId)
    .eq('orders.account_id', accountId)
    .neq('orders.status', 'cancelled')
    .limit(1));
  return (rows as unknown[]).length > 0;
}

// ---------- coupons ----------
export async function listCoupons(): Promise<Coupon[]> {
  const rows = must(await sb().from('coupons').select('*').eq('active', true)) as
    { code: string; type: Coupon['type']; value: number; min_subtotal: number; max_discount: number | null; description: string }[];
  return rows.map((c) => ({
    code: c.code,
    type: c.type,
    value: c.value,
    minSubtotal: c.min_subtotal,
    ...(c.max_discount != null ? { maxDiscount: c.max_discount } : {}),
    description: c.description,
  }));
}

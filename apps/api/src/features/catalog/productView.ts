import type { Product, ProductView } from '../../types.ts';
import type { RatingStats } from './repo.ts';

/** Adds rating, review count, lowest price and stock flag. `stats` comes from ratingStats(). */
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

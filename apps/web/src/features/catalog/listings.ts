import type { Product, ProductListing } from '../../shared/types.ts';

/** One card per product size, the way the Figma product grids are laid out. */
export function listings(products: Product[]): ProductListing[] {
  return products.flatMap((p) =>
    p.variants.map((v) => ({ key: `${p.id}:${v.id}`, product: p, variant: v })),
  );
}

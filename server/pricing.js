// Cart pricing. The server always recomputes totals from its own catalogue, never trusting client prices.

export const FREE_SHIPPING_MIN = 999;
export const SHIPPING_FEE = 79;
export const MAX_QTY = 10;

export function findCoupon(coupons, code) {
  if (!code) return null;
  return coupons.find((c) => c.code === String(code).trim().toUpperCase()) || null;
}

export function couponDiscount(coupon, subtotal) {
  if (!coupon) return 0;
  if (subtotal < coupon.minSubtotal) return 0;
  const raw = coupon.type === 'percent' ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
  return Math.min(raw, coupon.maxDiscount ?? raw, subtotal);
}

/**
 * @param {{products: any[], coupons: any[]}} store
 * @param {{productId: string, variantId: string, qty: number}[]} items
 * @param {string} [code]
 */
export function quote(store, items, code) {
  const lines = [];
  const errors = [];
  const seen = new Map();

  for (const raw of Array.isArray(items) ? items : []) {
    const qty = Math.floor(Number(raw?.qty));
    const product = store.products.find((p) => p.id === raw?.productId && p.active !== false);
    const variant = product?.variants.find((v) => v.id === raw?.variantId);
    if (!product || !variant) {
      errors.push({ productId: raw?.productId, variantId: raw?.variantId, error: 'This item is no longer available.' });
      continue;
    }
    if (!Number.isFinite(qty) || qty < 1) continue;
    const key = `${product.id}:${variant.id}`;
    const wanted = Math.min(MAX_QTY, (seen.get(key) || 0) + qty);
    seen.set(key, wanted);
  }

  for (const [key, wanted] of seen) {
    const [productId, variantId] = key.split(':');
    const product = store.products.find((p) => p.id === productId);
    const variant = product.variants.find((v) => v.id === variantId);
    const qty = Math.min(wanted, variant.stock);
    if (variant.stock <= 0) {
      errors.push({ productId, variantId, error: `${product.name} (${variant.label}) is out of stock.` });
      continue;
    }
    if (qty < wanted) errors.push({ productId, variantId, error: `Only ${variant.stock} left of ${product.name} (${variant.label}).` });
    lines.push({
      productId,
      variantId,
      name: product.name,
      brand: product.brand,
      variant: variant.label,
      flavor: product.flavor,
      image: product.thumb || product.image,
      slug: product.slug,
      price: variant.price,
      mrp: variant.mrp,
      qty,
      lineTotal: variant.price * qty,
      stock: variant.stock,
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const mrpTotal = lines.reduce((s, l) => s + l.mrp * l.qty, 0);
  const coupon = findCoupon(store.coupons, code);
  let couponError = null;
  if (code && !coupon) couponError = 'That coupon code is not valid.';
  else if (coupon && subtotal < coupon.minSubtotal) couponError = `${coupon.code} needs a subtotal of ₹${coupon.minSubtotal.toLocaleString('en-IN')} or more.`;
  const discount = couponError ? 0 : couponDiscount(coupon, subtotal);
  const afterDiscount = subtotal - discount;
  const shipping = lines.length === 0 || afterDiscount >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;

  return {
    lines,
    errors,
    subtotal,
    savings: mrpTotal - subtotal,
    coupon: coupon && !couponError ? { code: coupon.code, description: coupon.description } : null,
    couponError,
    discount,
    shipping,
    total: afterDiscount + shipping,
    freeShippingMin: FREE_SHIPPING_MIN,
  };
}

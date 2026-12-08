import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, SHIPPING_FEE } from '../pricing.js';
import * as seed from '../seed.js';

const store = () => ({ products: structuredClone(seed.products), coupons: seed.coupons });

test('prices come from the catalogue, not the client', () => {
  const q = quote(store(), [{ productId: 'p-c9-mass-gainer', variantId: 'c9-1kg', qty: 2, price: 1 }]);
  assert.equal(q.subtotal, 1899 * 2);
  assert.equal(q.shipping, 0);
  assert.equal(q.total, 3798);
});

test('shipping is charged under the free-shipping threshold', () => {
  const q = quote(store(), [{ productId: 'p-c9-mass-gainer', variantId: 'c9-500g', qty: 1 }]);
  assert.equal(q.shipping, SHIPPING_FEE);
  assert.equal(q.total, 749 + SHIPPING_FEE);
});

test('percent coupon is capped', () => {
  const q = quote(store(), [{ productId: 'p-outlast-iso', variantId: 'out-5lb', qty: 1 }], 'godsplan10');
  assert.equal(q.discount, 500);
  assert.equal(q.coupon.code, 'GODSPLAN10');
});

test('flat coupon respects its minimum', () => {
  const q = quote(store(), [{ productId: 'p-c9-mass-gainer', variantId: 'c9-500g', qty: 1 }], 'FIRSTGAIN');
  assert.equal(q.discount, 0);
  assert.match(q.couponError, /1,999/);
});

test('quantity is limited by stock and duplicates merge', () => {
  const s = store();
  s.products[2].variants[1].stock = 3;
  const q = quote(s, [
    { productId: 'p-outlast-iso', variantId: 'out-5lb', qty: 2 },
    { productId: 'p-outlast-iso', variantId: 'out-5lb', qty: 2 },
  ]);
  assert.equal(q.lines.length, 1);
  assert.equal(q.lines[0].qty, 3);
  assert.equal(q.errors.length, 1);
});

test('unknown items are reported, not priced', () => {
  const q = quote(store(), [{ productId: 'nope', variantId: 'x', qty: 1 }]);
  assert.equal(q.lines.length, 0);
  assert.equal(q.total, 0);
  assert.equal(q.errors.length, 1);
});

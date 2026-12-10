import { expect, test } from "bun:test";
import { quote, SHIPPING_FEE } from "../src/services/pricing.ts";
import * as seed from "../scripts/seed-data.ts";

const store = () => ({ products: structuredClone(seed.products), coupons: seed.coupons });

test("prices come from the catalogue, not the client", () => {
  const q = quote(store(), [
    { productId: "p-c9-mass-gainer", variantId: "c9-1kg", qty: 2, price: 1 },
  ]);
  expect(q.subtotal).toBe(1899 * 2);
  expect(q.total).toBe(3798 + SHIPPING_FEE);
});

test("every order pays the flat shipping fee, however large", () => {
  const small = quote(store(), [{ productId: "p-c9-mass-gainer", variantId: "c9-500g", qty: 1 }]);
  expect(small.shipping).toBe(SHIPPING_FEE);
  expect(small.total).toBe(749 + SHIPPING_FEE);
  const large = quote(store(), [{ productId: "p-gnc-pro-gainer", variantId: "gnc-3kg", qty: 3 }]);
  expect(large.shipping).toBe(SHIPPING_FEE);
});

test("an empty cart has no shipping", () => {
  expect(quote(store(), []).shipping).toBe(0);
});

test("percent coupon is capped", () => {
  const q = quote(
    store(),
    [{ productId: "p-outlast-iso", variantId: "out-5lb", qty: 1 }],
    "godsplan10",
  );
  expect(q.discount).toBe(500);
  expect(q.coupon?.code).toBe("GODSPLAN10");
});

test("flat coupon respects its minimum", () => {
  const q = quote(
    store(),
    [{ productId: "p-c9-mass-gainer", variantId: "c9-500g", qty: 1 }],
    "FIRSTGAIN",
  );
  expect(q.discount).toBe(0);
  expect(q.couponError ?? "").toMatch(/1,999/);
});

test("quantity is limited by stock and duplicates merge", () => {
  const s = store();
  s.products[2]!.variants[1]!.stock = 3;
  const q = quote(s, [
    { productId: "p-outlast-iso", variantId: "out-5lb", qty: 2 },
    { productId: "p-outlast-iso", variantId: "out-5lb", qty: 2 },
  ]);
  expect(q.lines.length).toBe(1);
  expect(q.lines[0]!.qty).toBe(3);
  expect(q.errors.length).toBe(1);
});

test("unknown items are reported, not priced", () => {
  const q = quote(store(), [{ productId: "nope", variantId: "x", qty: 1 }]);
  expect(q.lines.length).toBe(0);
  expect(q.total).toBe(0);
  expect(q.errors.length).toBe(1);
});

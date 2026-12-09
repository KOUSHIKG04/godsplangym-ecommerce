// Loads the store into Supabase: `npm run db:import` (from apps/api).
//
// Source: apps/api/data/db.json when it exists (the old JSON store, so live
// stock, accounts, orders, reviews, subscribers and messages carry over),
// otherwise the starter catalogue in src/seed.ts.
// Safe to run more than once: rows that already exist are left as they are,
// except products, which are updated from the source.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT, loadEnv, must, sb } from '../db.ts';
import * as seed from '../seed.ts';
import type { Category, ContactMessage, Coupon, Order, Product, Review, Subscriber, User } from '../types.ts';

interface Source {
  categories: Category[];
  products: Product[];
  reviews: Review[];
  coupons: Coupon[];
  users?: User[];
  orders?: Order[];
  subscribers?: Subscriber[];
  messages?: ContactMessage[];
}

loadEnv();
const file = path.join(DATA_ROOT, 'data', 'db.json');
const now = Date.now();
const src: Source = fs.existsSync(file)
  ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Source)
  : {
      categories: seed.categories,
      products: seed.products,
      reviews: seed.reviews.map((r, i) => ({ id: `r${i + 1}`, ...r, verified: true, createdAt: new Date(now).toISOString() })),
      coupons: seed.coupons,
    };
console.log(`Importing from ${fs.existsSync(file) ? file : 'src/seed.ts'}`);

const db = sb();
// Keeps catalogue order: products are listed oldest first.
const stamp = (iso: string | undefined, i: number) => new Date((iso ? Date.parse(iso) : now) + i).toISOString();

must(await db.from('categories').upsert(src.categories.map((c, i) => ({ ...c, sort: i })), { onConflict: 'id' }));

for (const [i, p] of src.products.entries()) {
  must(await db.rpc('save_product', {
    p_product: {
      id: p.id, slug: p.slug, name: p.name, brand: p.brand, category_id: p.category,
      image: p.image, thumb: p.thumb ?? null, hero_color: p.heroColor ?? null,
      headline: p.headline ?? [], flavor: p.flavor ?? '', tags: p.tags ?? [], badge: p.badge ?? '',
      description: p.description ?? '', highlights: p.highlights ?? [], nutrition: p.nutrition ?? [],
      how_to_use: p.howToUse ?? '', active: p.active !== false,
    },
    p_variants: p.variants,
  }));
  must(await db.from('products').update({ created_at: stamp(p.createdAt, i) }).eq('id', p.id));
}

must(await db.from('coupons').upsert(src.coupons.map((c) => ({
  code: c.code, type: c.type, value: c.value, min_subtotal: c.minSubtotal,
  max_discount: c.maxDiscount ?? null, description: c.description,
})), { onConflict: 'code', ignoreDuplicates: true }));

const users = src.users ?? [];
if (users.length) {
  must(await db.from('accounts').upsert(users.map((u) => ({
    id: u.id, name: u.name, email: u.email ? u.email.toLowerCase() : null, phone: u.phone || null,
    role: u.role, password_hash: u.password, addresses: u.addresses ?? [], created_at: u.createdAt,
  })), { onConflict: 'id', ignoreDuplicates: true }));
  const wishes = users.flatMap((u) => (u.wishlist ?? []).map((productId) => ({ account_id: u.id, product_id: productId })))
    .filter((w) => src.products.some((p) => p.id === w.product_id));
  if (wishes.length) must(await db.from('wishlist_items').upsert(wishes, { onConflict: 'account_id,product_id', ignoreDuplicates: true }));
}

const userIds = new Set(users.map((u) => u.id));
must(await db.from('reviews').upsert(src.reviews.map((r) => ({
  id: r.id, product_id: r.productId, account_id: r.userId && userIds.has(r.userId) ? r.userId : null,
  name: r.name, city: r.city ?? '', rating: r.rating, body: r.text, verified: r.verified, created_at: r.createdAt,
})), { onConflict: 'id', ignoreDuplicates: true }));

// Orders are copied as they are (their stock was already taken in the old store).
for (const o of src.orders ?? []) {
  const { error } = await db.from('orders').insert({
    id: o.id, number: o.number, access_key: o.accessKey, account_id: o.userId && userIds.has(o.userId) ? o.userId : null,
    customer_name: o.customer.name, customer_email: o.customer.email, customer_phone: o.customer.phone,
    address: o.address, subtotal: o.subtotal, discount: o.discount, coupon: o.coupon, shipping: o.shipping,
    total: o.total, payment_method: o.paymentMethod, payment_status: o.paymentStatus,
    payment_ref: o.paymentRef ?? null, status: o.status, restocked: o.status === 'cancelled', created_at: o.createdAt,
  });
  if (error?.code === '23505') continue; // already imported
  if (error) throw new Error(`Order ${o.number}: ${error.message}`);
  must(await db.from('order_items').insert(o.items.map((l, i) => ({
    order_id: o.id, line_no: i + 1, product_id: l.productId, variant_id: l.variantId, name: l.name,
    brand: l.brand, variant: l.variant, flavor: l.flavor ?? '', image: l.image, slug: l.slug,
    price: l.price, mrp: l.mrp, qty: l.qty, line_total: l.lineTotal,
  }))));
  must(await db.from('order_events').insert(o.history.map((h) => ({ order_id: o.id, status: h.status, note: h.note ?? null, at: h.at }))));
}

if (src.subscribers?.length) {
  must(await db.from('subscribers').upsert(src.subscribers.map((s) => ({ email: s.email, created_at: s.createdAt })), { onConflict: 'email', ignoreDuplicates: true }));
}
if (src.messages?.length) {
  must(await db.from('contact_messages').upsert(src.messages.map((m) => ({ id: m.id, name: m.name, email: m.email, message: m.message, created_at: m.createdAt })), { onConflict: 'id', ignoreDuplicates: true }));
}

console.log(`Done: ${src.categories.length} categories, ${src.products.length} products, ${src.reviews.length} reviews, ${src.coupons.length} coupons, ${users.length} accounts, ${(src.orders ?? []).length} orders.`);

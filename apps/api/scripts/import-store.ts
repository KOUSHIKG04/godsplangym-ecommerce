// Loads a store (the starter catalogue, or the old JSON store) into the database.
// Safe to run more than once: rows that already exist are left as they are, except products,
// which are updated from the source.
import type {
  Address,
  Category,
  ContactMessage,
  Coupon,
  Order,
  Product,
  Review,
  Subscriber,
} from "@gods-plan/shared";
import { json, type Sql } from "../src/lib/db.ts";
import { saveProduct } from "../src/repositories/catalog.ts";
import * as seed from "./seed-data.ts";

/** An account as the old JSON store kept it. */
export interface LegacyUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "customer" | "admin";
  password: string;
  addresses: Address[];
  wishlist: string[];
  createdAt: string;
}

export interface StoreSource {
  categories: Category[];
  products: Product[];
  reviews: Review[];
  coupons: Coupon[];
  users?: LegacyUser[];
  orders?: (Order & { accessKey: string })[];
  subscribers?: Subscriber[];
  messages?: ContactMessage[];
}

export function starterStore(now = Date.now()): StoreSource {
  return {
    categories: seed.categories,
    products: seed.products,
    reviews: seed.reviews.map((r, i) => ({
      id: `r${i + 1}`,
      ...r,
      verified: true,
      createdAt: new Date(now).toISOString(),
    })),
    coupons: seed.coupons,
  };
}

export async function importStore(sql: Sql, src: StoreSource): Promise<string> {
  const now = Date.now();
  // Keeps catalogue order: products are listed oldest first.
  const stamp = (iso: string | undefined, i: number) =>
    new Date((iso ? Date.parse(iso) : now) + i).toISOString();

  for (const [i, c] of src.categories.entries()) {
    await sql`insert into categories (id, name, tagline, sort) values (${c.id}, ${c.name}, ${c.tagline}, ${i})
              on conflict (id) do update set name = excluded.name, tagline = excluded.tagline, sort = excluded.sort`;
  }

  for (const [i, p] of src.products.entries()) {
    await saveProduct(sql, { ...p, active: p.active !== false });
    await sql`update products set created_at = ${stamp(p.createdAt, i)} where id = ${p.id}`;
  }

  for (const c of src.coupons) {
    await sql`insert into coupons (code, type, value, min_subtotal, max_discount, description)
              values (${c.code}, ${c.type}, ${c.value}, ${c.minSubtotal}, ${c.maxDiscount ?? null}, ${c.description})
              on conflict do nothing`;
  }

  const users = src.users ?? [];
  const userIds = new Set(users.map((u) => u.id));
  const productIds = new Set(src.products.map((p) => p.id));
  for (const u of users) {
    await sql`insert into accounts (id, name, email, phone, role, password_hash, addresses, created_at)
              values (${u.id}, ${u.name}, ${u.email ? u.email.toLowerCase() : null}, ${u.phone || null},
                      ${u.role}, ${u.password}, ${json(sql, u.addresses ?? [])}, ${u.createdAt})
              on conflict do nothing`;
    for (const productId of (u.wishlist ?? []).filter((id) => productIds.has(id))) {
      await sql`insert into wishlist_items (account_id, product_id) values (${u.id}, ${productId}) on conflict do nothing`;
    }
  }

  for (const r of src.reviews) {
    await sql`insert into reviews (id, product_id, account_id, name, city, rating, body, verified, created_at)
              values (${r.id}, ${r.productId}, ${r.userId && userIds.has(r.userId) ? r.userId : null},
                      ${r.name}, ${r.city ?? ""}, ${r.rating}, ${r.text}, ${r.verified}, ${r.createdAt})
              on conflict do nothing`;
  }

  // Orders are copied as they are (their stock was already taken in the old store).
  for (const o of src.orders ?? []) {
    const inserted = await sql`
      insert into orders (id, number, access_key, account_id, customer_name, customer_email, customer_phone,
                          address, subtotal, discount, coupon, shipping, total, payment_method, payment_status,
                          payment_ref, status, restocked, created_at)
      values (${o.id}, ${o.number}, ${o.accessKey}, ${o.userId && userIds.has(o.userId) ? o.userId : null},
              ${o.customer.name}, ${o.customer.email}, ${o.customer.phone}, ${json(sql, o.address)},
              ${o.subtotal}, ${o.discount}, ${o.coupon}, ${o.shipping}, ${o.total}, ${o.paymentMethod},
              ${o.paymentStatus}, ${o.paymentRef ?? null}, ${o.status}, ${o.status === "cancelled"}, ${o.createdAt})
      on conflict do nothing
      returning id`;
    if (!inserted.length) continue; // already imported
    for (const [i, l] of o.items.entries()) {
      await sql`insert into order_items (order_id, line_no, product_id, variant_id, name, brand, variant, flavor,
                                         image, slug, price, mrp, qty, line_total)
                values (${o.id}, ${i + 1}, ${l.productId}, ${l.variantId}, ${l.name}, ${l.brand}, ${l.variant},
                        ${l.flavor ?? ""}, ${l.image}, ${l.slug}, ${l.price}, ${l.mrp}, ${l.qty}, ${l.lineTotal})`;
    }
    for (const h of o.history) {
      await sql`insert into order_events (order_id, status, note, at) values (${o.id}, ${h.status}, ${h.note ?? null}, ${h.at})`;
    }
  }

  for (const s of src.subscribers ?? []) {
    await sql`insert into subscribers (email, created_at) values (${s.email}, ${s.createdAt}) on conflict do nothing`;
  }
  for (const m of src.messages ?? []) {
    await sql`insert into contact_messages (id, name, email, message, created_at)
              values (${m.id}, ${m.name}, ${m.email}, ${m.message}, ${m.createdAt}) on conflict do nothing`;
  }

  return `${src.categories.length} categories, ${src.products.length} products, ${src.reviews.length} reviews, ${src.coupons.length} coupons, ${users.length} accounts, ${(src.orders ?? []).length} orders`;
}

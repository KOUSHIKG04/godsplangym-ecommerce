import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type {
  AdminStats,
  CartQuote,
  Order,
  PlacedOrder,
  ProductView,
  PublicUser,
  RazorpayCheckout,
} from "@gods-plan/shared";
import { checkoutSignature } from "../src/lib/razorpay.ts";
import { ADMIN, CHECKOUT, ORIGIN, RZP_SECRET, startTestApi, type TestApi } from "./harness.ts";

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(async () => {
  await api.stop();
});

const stockOf = async (variantId: string) =>
  (
    await api.deps.sql<
      { stock: number }[]
    >`select stock from product_variants where id = ${variantId}`
  )[0]!.stock;

const ITEM = { productId: "p-c9-mass-gainer", variantId: "c9-1kg", qty: 2 };

async function signIn(phone: string) {
  const client = api.client();
  const res = await client.post<{ user: PublicUser }>("/api/auth/register", {
    name: "Ravi",
    phone,
    password: "password123",
  });
  expect(res.status).toBe(201);
  return client;
}

describe("mobile-number accounts", () => {
  const phone = "9876500001";

  test("sign-up requires a mobile number and stores no email", async () => {
    const missing = await api
      .client()
      .post("/api/auth/register", { name: "Ravi", password: "password123" });
    expect(missing.status).toBe(422);
    expect(missing.body.error.fields?.phone).toBeDefined();

    const client = api.client();
    const ok = await client.post<{ user: PublicUser }>("/api/auth/register", {
      name: "Ravi",
      phone,
      password: "password123",
    });
    expect(ok.status).toBe(201);
    expect(ok.body.user.phone).toBe(phone);
    expect(ok.body.user.email).toBe("");
    expect(JSON.stringify(ok.body)).not.toContain("password");
  });

  test("the session is an HttpOnly cookie, not a token in the body", async () => {
    const client = api.client();
    const res = await client.post("/api/auth/login", {
      identifier: phone,
      password: "password123",
    });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty("token");
    const cookie = res.headers.getSetCookie().find((line) => line.startsWith("gp_session="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api/i);

    expect((await client.get<{ user: PublicUser }>("/api/auth/me")).body.user.phone).toBe(phone);
    await client.post("/api/auth/logout");
    expect((await client.get("/api/auth/me")).status).toBe(401);
  });

  test("a mobile number can only be registered once", async () => {
    const dup = await api
      .client()
      .post("/api/auth/register", { name: "Someone", phone, password: "password123" });
    expect(dup.status).toBe(409);
  });

  test("log in with the mobile number, with or without +91", async () => {
    for (const identifier of [phone, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`]) {
      const res = await api
        .client()
        .post("/api/auth/login", { identifier, password: "password123" });
      expect(res.status).toBe(200);
    }
  });

  test("wrong password is rejected, and repeated failures are limited", async () => {
    const client = api.client();
    const wrong = await client.post("/api/auth/login", {
      identifier: phone,
      password: "nope-nope",
    });
    expect(wrong.status).toBe(401);
    for (let i = 0; i < 8; i++)
      await client.post("/api/auth/login", { identifier: phone, password: "nope-nope" });
    const limited = await client.post("/api/auth/login", {
      identifier: phone,
      password: "password123",
    });
    expect(limited.status).toBe(429);
  });

  test("a forged cookie is ignored", async () => {
    const client = api.client();
    client.cookies.set("gp_session", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1X2FkbWluIn0.forged");
    expect((await client.get("/api/auth/me")).status).toBe(401);
  });

  test("writes from another site are refused", async () => {
    const res = await api.client().call(
      "POST",
      "/api/auth/login",
      { identifier: phone, password: "password123" },
      {
        origin: "https://evil.example",
      },
    );
    expect(res.status).toBe(403);
  });

  test("the profile keeps mobile numbers unique", async () => {
    const client = await signIn("9876500002");
    const clash = await client.call("PATCH", "/api/me", { phone });
    expect(clash.status).toBe(409);
    const ok = await client.call<{ user: PublicUser }>("PATCH", "/api/me", { name: "Ravi K" });
    expect(ok.body.user.name).toBe("Ravi K");
  });
});

describe("catalogue", () => {
  test("lists products with ratings and filters by category", async () => {
    const all = await api
      .client()
      .get<{ products: ProductView[]; brands: string[] }>("/api/products");
    expect(all.status).toBe(200);
    expect(all.headers.get("cache-control")).toContain("public");
    expect(all.body.products.length).toBe(3);
    expect(all.body.products[0]!.reviewCount).toBeGreaterThan(0);
    const gainers = await api
      .client()
      .get<{ products: ProductView[] }>("/api/products?category=gainers");
    expect(gainers.body.products.every((p) => p.category === "gainers")).toBe(true);
  });

  test("categories carry their product count", async () => {
    const res = await api.client().get<{ id: string; count: number }[]>("/api/categories");
    expect(res.body.find((c) => c.id === "gainers")?.count).toBe(2);
  });

  test("product detail by slug, with reviews and related products", async () => {
    const res = await api
      .client()
      .get<{ product: ProductView; reviews: unknown[]; related: unknown[] }>(
        "/api/products/c9-muscle-mass-gainer",
      );
    expect(res.body.product.id).toBe("p-c9-mass-gainer");
    expect(res.body.reviews.length).toBe(2);
    expect(res.body.related.length).toBe(2);
    expect((await api.client().get("/api/products/nope")).status).toBe(404);
  });

  test("reviews need a log-in and a rating from 1 to 5", async () => {
    const path = "/api/products/c9-muscle-mass-gainer/reviews";
    expect(
      (await api.client().post(path, { rating: 5, text: "Great gainer, mixes well." })).status,
    ).toBe(401);
    const client = await signIn("9876500003");
    expect((await client.post(path, { rating: 9, text: "Great gainer, mixes well." })).status).toBe(
      422,
    );
    const ok = await client.post<{ verified: boolean }>(path, {
      rating: 5,
      text: "Great gainer, mixes well.",
    });
    expect(ok.status).toBe(201);
    expect(ok.body.verified).toBe(false);
  });
});

describe("orders and payment", () => {
  test("the cart is priced by the server", async () => {
    const res = await api.client().post<CartQuote>("/api/cart/quote", {
      items: [{ ...ITEM, price: 1 }],
      coupon: "GODSPLAN10",
    });
    expect(res.body.subtotal).toBe(1899 * 2);
    expect(res.body.discount).toBe(380);
  });

  test("checkout fields are checked, with errors per field", async () => {
    const res = await api.client().post("/api/orders", {
      ...CHECKOUT,
      address: { ...CHECKOUT.address, pincode: "12" },
      items: [ITEM],
    });
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.error.fields ?? {})).toEqual(["address.pincode"]);
  });

  test("cash on delivery is refused", async () => {
    const res = await api
      .client()
      .post("/api/orders", { ...CHECKOUT, paymentMethod: "cod", items: [ITEM] });
    expect(res.status).toBe(400);
  });

  test("a guest order takes stock, pays with Razorpay and is confirmed", async () => {
    const before = await stockOf("c9-1kg");
    const guest = api.client();
    const placed = await guest.post<PlacedOrder>("/api/orders", { ...CHECKOUT, items: [ITEM] });
    expect(placed.status).toBe(201);
    const { order, accessKey } = placed.body;
    expect(order.total).toBe(1899 * 2 + 79);
    expect(order.status).toBe("pending_payment");
    expect(order).not.toHaveProperty("accessKey");
    expect(await stockOf("c9-1kg")).toBe(before - 2);

    // Someone else cannot open it; the access key can.
    expect((await api.client().get(`/api/orders/${order.id}`)).status).toBe(404);
    const key = { "x-order-key": accessKey };
    expect((await guest.get(`/api/orders/${order.id}`, key)).status).toBe(200);

    const start = await guest.post<RazorpayCheckout>(`/api/orders/${order.id}/razorpay`, {}, key);
    expect(start.status).toBe(200);
    expect(start.body.amount).toBe(order.total * 100);
    // Asking again reuses the same Razorpay order.
    const again = await guest.post<RazorpayCheckout>(`/api/orders/${order.id}/razorpay`, {}, key);
    expect(again.body.razorpayOrderId).toBe(start.body.razorpayOrderId);

    const bad = await guest.post(
      `/api/orders/${order.id}/verify-payment`,
      {
        razorpay_order_id: start.body.razorpayOrderId,
        razorpay_payment_id: "pay_1",
        razorpay_signature: "x",
      },
      key,
    );
    expect(bad.status).toBe(400);

    const paid = await guest.post<Order>(
      `/api/orders/${order.id}/verify-payment`,
      {
        razorpay_order_id: start.body.razorpayOrderId,
        razorpay_payment_id: "pay_1",
        razorpay_signature: checkoutSignature(RZP_SECRET, start.body.razorpayOrderId, "pay_1"),
      },
      key,
    );
    expect(paid.status).toBe(200);
    expect(paid.body.status).toBe("confirmed");
    expect(paid.body.paymentStatus).toBe("paid");
    expect(paid.body.history.map((h) => h.status)).toEqual(["pending_payment", "confirmed"]);
  });

  test("cancelling puts the stock back once", async () => {
    const client = api.client();
    const before = await stockOf("c9-1kg");
    const { order, accessKey } = (
      await client.post<PlacedOrder>("/api/orders", { ...CHECKOUT, items: [ITEM] })
    ).body;
    const key = { "x-order-key": accessKey };
    const cancelled = await client.post<Order>(`/api/orders/${order.id}/cancel`, {}, key);
    expect(cancelled.body.status).toBe("cancelled");
    expect(await stockOf("c9-1kg")).toBe(before);
    expect((await client.post(`/api/orders/${order.id}/cancel`, {}, key)).status).toBe(409);
    expect(await stockOf("c9-1kg")).toBe(before);
  });

  test("more than the stock is refused", async () => {
    await api.deps.sql`update product_variants set stock = 1 where id = 'gnc-1kg'`;
    const res = await api.client().post("/api/orders", {
      ...CHECKOUT,
      items: [{ productId: "p-gnc-pro-gainer", variantId: "gnc-1kg", qty: 2 }],
    });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain("Only 1 left");
  });

  test("a signed-in customer sees their orders and saved address", async () => {
    const client = await signIn("9876500004");
    await client.post("/api/orders", { ...CHECKOUT, items: [ITEM] });
    const mine = await client.get<Order[]>("/api/me/orders");
    expect(mine.body.length).toBe(1);
    const me = await client.get<{ user: PublicUser }>("/api/auth/me");
    expect(me.body.user.addresses[0]?.pincode).toBe("577201");
  });

  test("tracking shows progress but no contact details", async () => {
    const { order } = (
      await api.client().post<PlacedOrder>("/api/orders", { ...CHECKOUT, items: [ITEM] })
    ).body;
    const res = await api
      .client()
      .get<Record<string, unknown>>(
        `/api/track?order=${order.number.toLowerCase()}&phone=${CHECKOUT.customer.phone}`,
      );
    expect(res.status).toBe(200);
    expect(res.body.city).toBe("Shivamogga");
    expect(res.body).not.toHaveProperty("customer");
    expect(res.body).not.toHaveProperty("address");
    expect(
      (await api.client().get(`/api/track?order=${order.number}&phone=9000000000`)).status,
    ).toBe(404);
  });

  test("unpaid orders expire after 30 minutes and return their stock", async () => {
    const before = await stockOf("out-2lb");
    const { order } = (
      await api.client().post<PlacedOrder>("/api/orders", {
        ...CHECKOUT,
        items: [{ productId: "p-outlast-iso", variantId: "out-2lb", qty: 1 }],
      })
    ).body;
    await api.stack.pg.exec(
      `reset role; update orders set created_at = now() - interval '31 minutes' where id = '${order.id}'; set role store_api`,
    );
    const rows = await api.deps.sql<{ n: number }[]>`select expire_unpaid_orders() as n`;
    expect(rows[0]!.n).toBeGreaterThanOrEqual(1);
    expect(await stockOf("out-2lb")).toBe(before);
  });
});

describe("admin", () => {
  const adminClient = async () => {
    const client = api.client();
    const res = await client.post("/api/auth/login", {
      identifier: ADMIN.email,
      password: ADMIN.password,
    });
    expect(res.status).toBe(200);
    return client;
  };

  test("customers and guests cannot use admin routes", async () => {
    expect((await api.client().get("/api/admin/stats")).status).toBe(401);
    expect((await (await signIn("9876500005")).get("/api/admin/stats")).status).toBe(403);
  });

  test("stats, orders and status changes", async () => {
    const admin = await adminClient();
    const stats = await admin.get<AdminStats>("/api/admin/stats");
    expect(stats.status).toBe(200);
    expect(stats.body.products).toBe(3);
    expect(stats.body.orders).toBeGreaterThan(0);

    const orders = (await admin.get<Order[]>("/api/admin/orders")).body;
    const confirmed = orders.find((o) => o.status === "confirmed")!;
    const packed = await admin.call<Order>("PATCH", `/api/admin/orders/${confirmed.id}`, {
      status: "packed",
    });
    expect(packed.body.status).toBe("packed");
    expect(
      (await admin.call("PATCH", `/api/admin/orders/${confirmed.id}`, { status: "lost" })).status,
    ).toBe(422);
  });

  test("create, edit and hide a product, with a photo upload", async () => {
    const admin = await adminClient();
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const upload = await admin.post<{ url: string }>("/api/admin/upload", { dataUrl: png });
    expect(upload.status).toBe(201);
    const photo = await api.app.request(upload.body.url);
    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/png");

    const created = await admin.post<ProductView>("/api/admin/products", {
      name: "Whey Isolate",
      brand: "MuscleBlaze",
      category: "protein",
      image: upload.body.url,
      tags: ["new"],
      variants: [{ label: "1 kg", price: 2499, mrp: 2999, stock: 12 }],
    });
    expect(created.status).toBe(201);
    expect(created.body.slug).toBe("muscleblaze-whey-isolate");
    expect(created.body.variants[0]!.price).toBe(2499);

    const edited = await admin.call<ProductView>("PUT", `/api/admin/products/${created.body.id}`, {
      name: "Whey Isolate",
      brand: "MuscleBlaze",
      category: "protein",
      variants: [...created.body.variants, { label: "2 kg", price: 4499 }],
    });
    expect(edited.body.variants.map((v) => v.label)).toEqual(["1 kg", "2 kg"]);
    expect(edited.body.image).toBe(upload.body.url);

    const bad = await admin.post("/api/admin/products", {
      name: "X Product",
      brand: "GNC",
      category: "nope",
      image: "/x.png",
      variants: [{ label: "1 kg", price: 1 }],
    });
    expect(bad.status).toBe(400);

    expect((await admin.call("DELETE", `/api/admin/products/${created.body.id}`)).status).toBe(200);
    expect((await api.client().get(`/api/products/${created.body.slug}`)).status).toBe(404);
  });

  test("newsletter and contact messages reach the admin", async () => {
    const visitor = api.client();
    expect((await visitor.post("/api/newsletter", { email: "Fan@Example.com" })).status).toBe(200);
    expect(
      (
        await visitor.post("/api/contact", {
          name: "Asha",
          email: "asha@example.com",
          message: "Do you ship to Goa?",
        })
      ).status,
    ).toBe(201);
    const admin = await adminClient();
    const subscribers = (await admin.get<{ email: string }[]>("/api/admin/subscribers")).body;
    expect(subscribers.map((s) => s.email)).toContain("fan@example.com");
    expect((await admin.get<unknown[]>("/api/admin/messages")).body.length).toBe(1);
  });
});

test("unknown API paths answer 404 as JSON", async () => {
  const res = await api.client().get("/api/nothing-here");
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe("not_found");
  expect(ORIGIN).toBe(api.deps.config.WEB_ORIGIN);
});

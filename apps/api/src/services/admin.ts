import {
  ORDER_STATUSES,
  type AdminStats,
  type Order,
  type OrderStatus,
  type Product,
  type ProductView,
  type productInputSchema,
} from "@gods-plan/shared";
import type { output } from "zod";
import type { Deps } from "../context.ts";
import { newId, randomBytesHex, randomInt } from "../lib/crypto.ts";
import { AppError, badRequest, conflict, notFound, unavailable } from "../lib/errors.ts";
import { countCustomers } from "../repositories/accounts.ts";
import {
  categoryExists,
  getProduct,
  hideProduct,
  listProducts,
  ratingStats,
  saveProduct,
  slugTaken,
} from "../repositories/catalog.ts";
import { countSubscribers } from "../repositories/marketing.ts";
import { getOrder, listOrders, orderStats, setOrderStatus } from "../repositories/orders.ts";
import { productView } from "./catalog.ts";
import { orderView } from "./orders.ts";

const LOW_STOCK = 10;

export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export async function stats({ sql }: Deps): Promise<AdminStats> {
  const [totals, customers, subscribers, products, recent] = await Promise.all([
    orderStats(sql),
    countCustomers(sql),
    countSubscribers(sql),
    listProducts(sql, { activeOnly: false }),
    listOrders(sql, 5),
  ]);
  const lowStock = products.flatMap((p) =>
    p.variants
      .filter((v) => v.stock <= LOW_STOCK)
      .map((v) => ({ productId: p.id, name: p.name, variant: v.label, stock: v.stock })),
  );
  return {
    revenue: totals.revenue,
    orders: totals.count,
    openOrders: totals.open,
    customers,
    subscribers,
    products: products.filter((p) => p.active !== false).length,
    lowStock,
    recent: recent.map(orderView),
  };
}

export async function allOrders({ sql }: Deps): Promise<Order[]> {
  return (await listOrders(sql)).map(orderView);
}

export async function changeOrderStatus(
  { sql }: Deps,
  id: string,
  status: OrderStatus,
): Promise<Order> {
  const order = await getOrder(sql, id);
  if (!order) throw notFound("Order");
  if (order.status === "cancelled") throw conflict("Cancelled orders cannot be changed.");
  if (status === order.status) return orderView(order);
  const ok = await setOrderStatus(sql, order.id, status, {
    note: "Updated by admin",
    allowedFrom: ORDER_STATUSES.filter((s) => s !== "cancelled"),
    restock: status === "cancelled",
    ...(status === "cancelled" && order.paymentStatus === "paid"
      ? { paymentStatus: "refund_initiated" as const }
      : {}),
    ...(status === "delivered" && order.paymentMethod === "cod"
      ? { paymentStatus: "paid" as const }
      : {}),
  });
  if (!ok) throw conflict("Cancelled orders cannot be changed.");
  return orderView((await getOrder(sql, order.id))!);
}

export async function allProducts({ sql }: Deps): Promise<ProductView[]> {
  const [products, ratings] = await Promise.all([
    listProducts(sql, { activeOnly: false }),
    ratingStats(sql),
  ]);
  return products.map((p) => productView(p, ratings));
}

type ProductInput = output<typeof productInputSchema>;

/** Fills in what the form leaves out, keeping the product's existing values where it has them. */
async function productFields(deps: Deps, input: ProductInput, existing?: Product) {
  if (!(await categoryExists(deps.sql, input.category))) {
    throw badRequest("Choose a valid category.", { category: "Choose a valid category." });
  }
  const image = input.image || existing?.image || "";
  if (!image) throw badRequest("Upload a product image.", { image: "Upload a product image." });
  return {
    name: input.name,
    brand: input.brand,
    category: input.category,
    image,
    thumb: input.thumb || image,
    flavor: input.flavor,
    description: input.description,
    howToUse: input.howToUse,
    badge: input.badge,
    heroColor: input.heroColor ?? existing?.heroColor ?? "#1C1C1C",
    tags: input.tags,
    highlights: input.highlights.filter(([value, label]) => value && label),
    nutrition: existing?.nutrition ?? [],
    headline: existing?.headline ?? input.name.toUpperCase().split(" ").slice(-3),
    variants: input.variants.map((v, i) => ({
      id: v.id || `${slugify(input.name).slice(0, 12)}-${i + 1}-${randomBytesHex(2)}`,
      label: v.label,
      price: v.price,
      mrp: Math.max(v.mrp ?? v.price, v.price),
      stock: v.stock,
    })),
  };
}

async function savedView(deps: Deps, id: string): Promise<ProductView> {
  const [saved, ratings] = await Promise.all([
    getProduct(deps.sql, id, { activeOnly: false }),
    ratingStats(deps.sql),
  ]);
  return productView(saved!, ratings);
}

export async function createProduct(deps: Deps, input: ProductInput): Promise<ProductView> {
  const fields = await productFields(deps, input);
  const base = fields.name.toLowerCase().includes(fields.brand.toLowerCase())
    ? fields.name
    : `${fields.brand} ${fields.name}`;
  let slug = slugify(base);
  while (await slugTaken(deps.sql, slug)) slug += `-${randomInt(10, 99)}`;
  const id = newId("p_");
  await saveProduct(deps.sql, { id, slug, ...fields, active: true });
  return savedView(deps, id);
}

export async function updateProduct(
  deps: Deps,
  id: string,
  input: ProductInput,
): Promise<ProductView> {
  const product = await getProduct(deps.sql, id, { activeOnly: false });
  if (!product) throw notFound("Product");
  await saveProduct(deps.sql, {
    ...product,
    ...(await productFields(deps, input, product)),
    active: input.active,
  });
  return savedView(deps, product.id);
}

/** Soft delete keeps past orders intact. */
export async function removeProduct({ sql }: Deps, id: string): Promise<void> {
  const product = await getProduct(sql, id, { activeOnly: false });
  if (!product) throw notFound("Product");
  await hideProduct(sql, product.id);
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export async function uploadImage({ files }: Deps, dataUrl: string): Promise<{ url: string }> {
  if (!files)
    throw unavailable("Image upload is not set up. Set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  const match = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(dataUrl);
  if (!match) throw badRequest("Upload a PNG, JPG or WebP image.");
  const [, type = "png", data = ""] = match;
  const body = Buffer.from(data, "base64");
  if (body.length > MAX_IMAGE_BYTES)
    throw new AppError(413, "too_large", "Image must be under 4 MB.");
  const file = `${Date.now()}-${randomBytesHex(4)}.${type === "jpeg" ? "jpg" : type}`;
  await files.put(file, new Uint8Array(body), `image/${type}`);
  return { url: `/uploads/${file}` };
}

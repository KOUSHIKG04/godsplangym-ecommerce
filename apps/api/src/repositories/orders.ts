// Stock changes always go through the SQL functions (create_order, set_order_status), which run
// in one transaction.
import type { Order, OrderStatus, PaymentStatus } from "@gods-plan/shared";
import { json, raised, type Db } from "../lib/db.ts";

/** An order as stored: with its guest access key and Razorpay order id. */
export interface StoredOrder extends Order {
  accessKey: string;
  razorpayOrderId: string | null;
}

type Row = Omit<StoredOrder, "customer" | "paymentRef"> & {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentRef: string | null;
  accountId: string | null;
};

const toOrder = (r: Row): StoredOrder => ({
  id: r.id,
  number: r.number,
  accessKey: r.accessKey,
  userId: r.accountId,
  customer: { name: r.customerName, email: r.customerEmail, phone: r.customerPhone },
  address: r.address,
  items: r.items,
  subtotal: r.subtotal,
  discount: r.discount,
  coupon: r.coupon,
  shipping: r.shipping,
  total: r.total,
  paymentMethod: r.paymentMethod,
  paymentStatus: r.paymentStatus,
  ...(r.paymentRef ? { paymentRef: r.paymentRef } : {}),
  status: r.status,
  history: r.history,
  createdAt: r.createdAt,
  razorpayOrderId: r.razorpayOrderId,
});

const orderQuery = (db: Db, where: ReturnType<Db>, limit: number | null = null) => db<Row[]>`
  select o.*,
         coalesce((select json_agg(json_strip_nulls(json_build_object(
                     'productId', i.product_id, 'variantId', i.variant_id, 'name', i.name,
                     'brand', i.brand, 'variant', i.variant, 'flavor', nullif(i.flavor, ''),
                     'image', i.image, 'slug', i.slug, 'price', i.price, 'mrp', i.mrp,
                     'qty', i.qty, 'lineTotal', i.line_total)) order by i.line_no)
                     from order_items i where i.order_id = o.id), '[]') as items,
         coalesce((select json_agg(json_strip_nulls(json_build_object(
                     'status', e.status, 'at', to_char(e.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                     'note', e.note)) order by e.at, e.id)
                     from order_events e where e.order_id = o.id), '[]') as history
    from orders o
   where ${where}
   order by o.created_at desc
   ${limit ? db`limit ${limit}` : db``}`;

/** By id or by the customer-facing number (e.g. GP-261209-1234). */
export async function getOrder(db: Db, idOrNumber: string): Promise<StoredOrder | null> {
  const rows = await orderQuery(db, db`(o.id = ${idOrNumber} or o.number = ${idOrNumber})`);
  const row = rows.find((r) => r.id === idOrNumber) ?? rows[0];
  return row ? toOrder(row) : null;
}

export async function listOrdersForAccount(db: Db, accountId: string): Promise<StoredOrder[]> {
  return (await orderQuery(db, db`o.account_id = ${accountId}`)).map(toOrder);
}

export async function listOrders(db: Db, limit?: number): Promise<StoredOrder[]> {
  return (await orderQuery(db, db`true`, limit ?? null)).map(toOrder);
}

export async function findTrackedOrder(
  db: Db,
  number: string,
  phone: string,
): Promise<StoredOrder | null> {
  const rows = await orderQuery(db, db`o.number = ${number} and o.customer_phone = ${phone}`);
  return rows[0] ? toOrder(rows[0]) : null;
}

/** Places the order and takes its stock. Returns the name of a short item instead when stock ran out. */
export async function createOrder(db: Db, o: StoredOrder): Promise<{ outOfStock: string } | null> {
  const order = {
    id: o.id,
    number: o.number,
    access_key: o.accessKey,
    account_id: o.userId,
    customer_name: o.customer.name,
    customer_email: o.customer.email,
    customer_phone: o.customer.phone,
    address: o.address,
    subtotal: o.subtotal,
    discount: o.discount,
    coupon: o.coupon,
    shipping: o.shipping,
    total: o.total,
    payment_method: o.paymentMethod,
    payment_status: o.paymentStatus,
    status: o.status,
  };
  const items = o.items.map((l) => ({
    product_id: l.productId,
    variant_id: l.variantId,
    name: l.name,
    brand: l.brand,
    variant: l.variant,
    flavor: l.flavor ?? "",
    image: l.image,
    slug: l.slug,
    price: l.price,
    mrp: l.mrp,
    qty: l.qty,
    line_total: l.lineTotal,
  }));
  try {
    await db`select create_order(${json(db, order)}, ${json(db, items)})`;
    return null;
  } catch (error) {
    const short = raised(error, "OUT_OF_STOCK");
    if (short !== null) return { outOfStock: short };
    throw error;
  }
}

export interface StatusChange {
  note?: string;
  /** The order must currently be in one of these statuses, or the change is refused. */
  allowedFrom?: OrderStatus[];
  restock?: boolean;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
}

/** Changes an order's status in one transaction. False if it was no longer in an allowed status. */
export async function setOrderStatus(
  db: Db,
  orderId: string,
  status: OrderStatus,
  change: StatusChange = {},
): Promise<boolean> {
  try {
    await db`
      select set_order_status(${orderId}, ${status}, ${change.note ?? null},
                              ${change.allowedFrom ?? null}::text[], ${change.restock ?? false},
                              ${change.paymentStatus ?? null}, ${change.paymentRef ?? null})`;
    return true;
  } catch (error) {
    if (raised(error, "STATUS_CONFLICT") !== null) return false;
    throw error;
  }
}

export async function expireUnpaidOrders(db: Db): Promise<number> {
  const rows = await db<{ n: number }[]>`select expire_unpaid_orders() as n`;
  return rows[0]?.n ?? 0;
}

export async function setRazorpayOrderId(
  db: Db,
  orderId: string,
  razorpayOrderId: string,
): Promise<void> {
  await db`update orders set razorpay_order_id = ${razorpayOrderId} where id = ${orderId}`;
}

export async function orderStats(
  db: Db,
): Promise<{ count: number; open: number; revenue: number }> {
  const rows = await db<{ count: number; open: number; revenue: number }[]>`
    select count(*)::int as count,
           count(*) filter (where status in ('confirmed', 'packed', 'shipped'))::int as open,
           coalesce(sum(total) filter (where status not in ('cancelled', 'pending_payment')), 0)::int as revenue
      from orders`;
  return rows[0] ?? { count: 0, open: 0, revenue: 0 };
}

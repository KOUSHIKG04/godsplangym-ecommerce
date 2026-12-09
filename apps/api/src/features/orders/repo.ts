// Orders against Supabase. Stock changes always go through the SQL functions
// (create_order, set_order_status), which run in one transaction.
import { must, raised, sb } from '../../db.ts';
import type { Address, Order, OrderItem, OrderStatus, PaymentStatus } from '../../types.ts';

const ORDER_SELECT = '*, order_items(*), order_events(status, note, at)';

interface OrderRow {
  id: string; number: string; access_key: string; account_id: string | null;
  customer_name: string; customer_email: string; customer_phone: string; address: Address;
  subtotal: number; discount: number; coupon: string | null; shipping: number; total: number;
  payment_method: Order['paymentMethod']; payment_status: PaymentStatus; payment_ref: string | null;
  razorpay_order_id: string | null; status: OrderStatus; created_at: string;
  order_items: (Omit<OrderItem, 'productId' | 'variantId' | 'lineTotal'> & { line_no: number; product_id: string; variant_id: string; line_total: number })[];
  order_events: { status: OrderStatus; note: string | null; at: string }[];
}

export interface StoredOrder extends Order { razorpayOrderId: string | null }

function toOrder(r: OrderRow): StoredOrder {
  return {
    id: r.id,
    number: r.number,
    accessKey: r.access_key,
    userId: r.account_id,
    customer: { name: r.customer_name, email: r.customer_email, phone: r.customer_phone },
    address: r.address,
    items: [...r.order_items].sort((a, b) => a.line_no - b.line_no).map((l) => ({
      productId: l.product_id,
      variantId: l.variant_id,
      name: l.name,
      brand: l.brand,
      variant: l.variant,
      ...(l.flavor ? { flavor: l.flavor } : {}),
      image: l.image,
      slug: l.slug,
      price: l.price,
      mrp: l.mrp,
      qty: l.qty,
      lineTotal: l.line_total,
    })),
    subtotal: r.subtotal,
    discount: r.discount,
    coupon: r.coupon,
    shipping: r.shipping,
    total: r.total,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    ...(r.payment_ref ? { paymentRef: r.payment_ref } : {}),
    status: r.status,
    history: [...r.order_events].sort((a, b) => a.at.localeCompare(b.at)).map((e) => ({ status: e.status, at: e.at, ...(e.note ? { note: e.note } : {}) })),
    createdAt: r.created_at,
    razorpayOrderId: r.razorpay_order_id,
  };
}

/** Finds an order by its id or its customer-facing number (e.g. GP-261209-1234). */
export async function getOrder(idOrNumber: string): Promise<StoredOrder | null> {
  for (const col of ['id', 'number']) {
    const row = must(await sb().from('orders').select(ORDER_SELECT).eq(col, idOrNumber).maybeSingle()) as OrderRow | null;
    if (row) return toOrder(row);
  }
  return null;
}

export async function listOrdersForAccount(accountId: string): Promise<StoredOrder[]> {
  const rows = must(await sb().from('orders').select(ORDER_SELECT).eq('account_id', accountId).order('created_at', { ascending: false })) as OrderRow[];
  return rows.map(toOrder);
}

export async function listOrders(limit?: number): Promise<StoredOrder[]> {
  let q = sb().from('orders').select(ORDER_SELECT).order('created_at', { ascending: false });
  if (limit) q = q.limit(limit);
  return (must(await q) as OrderRow[]).map(toOrder);
}

export async function findTrackedOrder(number: string, phone: string): Promise<StoredOrder | null> {
  const row = must(await sb().from('orders').select(ORDER_SELECT).eq('number', number).eq('customer_phone', phone).maybeSingle()) as OrderRow | null;
  return row ? toOrder(row) : null;
}

/** Places the order and takes its stock. Returns the name of a short item instead when stock ran out. */
export async function createOrder(o: Order): Promise<{ outOfStock: string } | null> {
  const { error } = await sb().rpc('create_order', {
    p_order: {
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
    },
    p_items: o.items.map((l) => ({
      product_id: l.productId,
      variant_id: l.variantId,
      name: l.name,
      brand: l.brand,
      variant: l.variant,
      flavor: l.flavor ?? '',
      image: l.image,
      slug: l.slug,
      price: l.price,
      mrp: l.mrp,
      qty: l.qty,
      line_total: l.lineTotal,
    })),
  });
  const short = raised(error, 'OUT_OF_STOCK');
  if (short !== null) return { outOfStock: short };
  if (error) throw new Error(`Database error: ${error.message}`);
  return null;
}

export interface StatusChange {
  note?: string;
  /** The order must currently be in one of these statuses, or the change is refused. */
  allowedFrom?: OrderStatus[];
  restock?: boolean;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
}

/** Changes an order's status in one transaction. Returns false if the order was no longer in an allowed status. */
export async function setOrderStatus(orderId: string, status: OrderStatus, change: StatusChange = {}): Promise<boolean> {
  const { error } = await sb().rpc('set_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_note: change.note ?? null,
    p_allowed_from: change.allowedFrom ?? null,
    p_restock: change.restock ?? false,
    p_payment_status: change.paymentStatus ?? null,
    p_payment_ref: change.paymentRef ?? null,
  });
  if (raised(error, 'STATUS_CONFLICT') !== null) return false;
  if (error) throw new Error(`Database error: ${error.message}`);
  return true;
}

export async function expireUnpaidOrders(): Promise<number> {
  return must(await sb().rpc('expire_unpaid_orders')) as number;
}

export async function setRazorpayOrderId(orderId: string, razorpayOrderId: string): Promise<void> {
  must(await sb().from('orders').update({ razorpay_order_id: razorpayOrderId }).eq('id', orderId));
}

export async function orderStats(): Promise<{ count: number; open: number; revenue: number }> {
  const rows = must(await sb().from('orders').select('status, total')) as { status: OrderStatus; total: number }[];
  return {
    count: rows.length,
    open: rows.filter((o) => ['confirmed', 'packed', 'shipped'].includes(o.status)).length,
    revenue: rows.filter((o) => o.status !== 'cancelled' && o.status !== 'pending_payment').reduce((s, o) => s + o.total, 0),
  };
}

import {
  toPaise,
  type CartQuote,
  type checkoutSchema,
  type Order,
  type PlacedOrder,
  type quoteSchema,
  type RazorpayCheckout,
  type TrackedOrder,
  type verifyPaymentSchema,
} from "@gods-plan/shared";
import type { output } from "zod";
import type { Deps } from "../context.ts";
import { newId, randomInt, randomToken, safeEqual } from "../lib/crypto.ts";
import { AppError, badRequest, conflict, notFound, unavailable } from "../lib/errors.ts";
import { enforceLimit, LIMITS } from "../lib/rate-limit.ts";
import { updateAccount, type Account } from "../repositories/accounts.ts";
import { listCoupons, listProducts } from "../repositories/catalog.ts";
import {
  createOrder,
  expireUnpaidOrders,
  findTrackedOrder,
  getOrder,
  setOrderStatus,
  setRazorpayOrderId,
  type StoredOrder,
} from "../repositories/orders.ts";
import { quote } from "./pricing.ts";

/** Unpaid online orders hold their stock this long, then are cancelled and restocked. */
const PAYMENT_WINDOW_MS = 30 * 60 * 1000;

export function orderNumber(now = new Date()): string {
  const ymd = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("");
  return `GP-${ymd}-${randomInt(1000, 9999)}`;
}

/** What the customer sees: no access key, no gateway ids. */
export function orderView({
  accessKey: _key,
  razorpayOrderId: _rzp,
  ...order
}: StoredOrder): Order {
  return order;
}

export function canSeeOrder(user: Account | null, orderKey: string, order: StoredOrder): boolean {
  if (user && (user.role === "admin" || order.userId === user.id)) return true;
  return safeEqual(orderKey, order.accessKey);
}

/** Loads an order the caller may see (owner, admin or holder of its access key). */
async function visibleOrder({ sql }: Deps, user: Account | null, orderKey: string, id: string) {
  const order = await getOrder(sql, id);
  if (!order || !canSeeOrder(user, orderKey, order)) throw notFound("Order");
  return order;
}

async function pricingData({ sql }: Deps) {
  const [products, coupons] = await Promise.all([listProducts(sql), listCoupons(sql)]);
  return { products, coupons };
}

export async function priceCart(deps: Deps, input: output<typeof quoteSchema>): Promise<CartQuote> {
  return quote(await pricingData(deps), input.items, input.coupon);
}

export async function placeOrder(
  deps: Deps,
  user: Account | null,
  input: output<typeof checkoutSchema>,
  ip: string,
): Promise<PlacedOrder> {
  const { sql, log } = deps;
  await enforceLimit(sql, LIMITS.order, ip);
  // Online payment only: cash on delivery is no longer offered (past COD orders still display and update).
  if (input.paymentMethod === "cod")
    throw badRequest("Cash on delivery is not available. Please pay online.");

  const q = quote(await pricingData(deps), input.items, input.coupon);
  if (!q.lines.length) throw badRequest("Your cart is empty.");
  if (q.errors.length) throw conflict(q.errors[0]!.error);
  if (q.couponError) throw badRequest(q.couponError);

  const now = new Date().toISOString();
  const order: StoredOrder = {
    id: newId("o_"),
    number: orderNumber(),
    accessKey: randomToken(16),
    razorpayOrderId: null,
    userId: user?.id ?? null,
    customer: input.customer,
    address: input.address,
    items: q.lines.map(({ stock: _stock, ...line }) => line),
    subtotal: q.subtotal,
    discount: q.discount,
    coupon: q.coupon?.code ?? null,
    shipping: q.shipping,
    total: q.total,
    paymentMethod: "online",
    paymentStatus: "awaiting",
    status: "pending_payment",
    history: [{ status: "pending_payment", at: now }],
    createdAt: now,
  };
  // Stock is taken inside the same transaction; two buyers cannot get the last unit.
  const failed = await createOrder(sql, order);
  if (failed) throw conflict(`Sorry, ${failed.outOfStock} just sold out. Please update your cart.`);

  if (user) {
    const key = JSON.stringify(input.address);
    const addresses = [
      input.address,
      ...user.addresses.filter((a) => JSON.stringify(a) !== key),
    ].slice(0, 5);
    await updateAccount(sql, user.id, {
      addresses,
      ...(user.phone ? {} : { phone: input.customer.phone }),
    }).catch((error: unknown) => {
      log.warn("saving address failed", { error: error instanceof Error ? error.name : "unknown" });
    });
  }
  return { order: orderView(order), accessKey: order.accessKey };
}

/** Step 1 of Razorpay checkout: create (or reuse) the Razorpay order for this order's total. */
export async function startPayment(
  deps: Deps,
  user: Account | null,
  orderKey: string,
  id: string,
  ip: string,
): Promise<RazorpayCheckout> {
  const { sql, gateway } = deps;
  await enforceLimit(sql, LIMITS.razorpay, ip);
  if (!gateway) throw unavailable("Online payment is not set up yet. Please try again later.");
  const order = await visibleOrder(deps, user, orderKey, id);
  if (order.paymentMethod !== "online" || order.status !== "pending_payment") {
    throw conflict("This order is not awaiting payment.");
  }
  const amount = toPaise(order.total); // always from the stored order, never from the browser
  let razorpayOrderId = order.razorpayOrderId;
  if (!razorpayOrderId) {
    razorpayOrderId = (
      await gateway.createOrder(amount, order.number, {
        order_id: order.id,
        order_number: order.number,
      })
    ).id;
    await setRazorpayOrderId(sql, order.id, razorpayOrderId);
  }
  const secondsLeft = Math.floor(
    (Date.parse(order.createdAt) + PAYMENT_WINDOW_MS - Date.now()) / 1000,
  );
  return {
    keyId: gateway.keyId,
    razorpayOrderId,
    amount,
    currency: "INR",
    orderNumber: order.number,
    // Close the payment window before the unpaid order is cancelled.
    timeout: Math.max(60, secondsLeft - 30),
    prefill: {
      name: order.customer.name,
      email: order.customer.email,
      contact: order.customer.phone,
    },
  };
}

/** Step 2: check the signature Razorpay gave the browser, then mark the order paid. */
export async function confirmPayment(
  deps: Deps,
  user: Account | null,
  orderKey: string,
  id: string,
  input: output<typeof verifyPaymentSchema>,
): Promise<Order> {
  const { sql, gateway, log } = deps;
  const order = await visibleOrder(deps, user, orderKey, id);
  const {
    razorpay_order_id: rzpOrderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
  } = input;
  if (
    !gateway ||
    !order.razorpayOrderId ||
    rzpOrderId !== order.razorpayOrderId ||
    !gateway.verifySignature(rzpOrderId, paymentId, signature)
  ) {
    throw badRequest(
      "Payment could not be verified. If money was deducted, it will be refunded automatically.",
    );
  }
  const expired = () =>
    conflict(
      `We received your payment but order ${order.number} had already expired. Please contact us with this order number for a refund.`,
    );
  if (order.status !== "pending_payment") {
    if (order.paymentStatus === "paid" && order.paymentRef === paymentId) return orderView(order); // already confirmed
    log.error("paid order was not pending", { order: order.number, status: order.status });
    throw expired();
  }
  const ok = await setOrderStatus(sql, order.id, "confirmed", {
    note: "Payment received",
    allowedFrom: ["pending_payment"],
    paymentStatus: "paid",
    paymentRef: paymentId,
  });
  if (!ok) throw expired();
  return orderView((await getOrder(sql, order.id))!);
}

export async function cancelOrder(
  deps: Deps,
  user: Account | null,
  orderKey: string,
  id: string,
): Promise<Order> {
  const order = await visibleOrder(deps, user, orderKey, id);
  const ok =
    ["pending_payment", "confirmed"].includes(order.status) &&
    (await setOrderStatus(deps.sql, order.id, "cancelled", {
      note: "Cancelled by customer",
      allowedFrom: ["pending_payment", "confirmed"],
      restock: true,
      ...(order.paymentStatus === "paid" ? { paymentStatus: "refund_initiated" as const } : {}),
    }));
  if (!ok) throw conflict("This order has already been packed and can no longer be cancelled.");
  return orderView((await getOrder(deps.sql, order.id))!);
}

export async function viewOrder(
  deps: Deps,
  user: Account | null,
  orderKey: string,
  id: string,
): Promise<Order> {
  return orderView(await visibleOrder(deps, user, orderKey, id));
}

/** Guest tracking by order number and phone: shows progress but no contact details. */
export async function trackOrder(
  { sql }: Deps,
  number: string,
  phone: string,
  ip: string,
): Promise<TrackedOrder> {
  await enforceLimit(sql, LIMITS.track, ip);
  const order = await findTrackedOrder(sql, number, phone);
  if (!order) throw new AppError(404, "not_found", "No order matches that order number and phone.");
  const { customer: _c, address, accessKey: _a, userId: _u, razorpayOrderId: _r, ...rest } = order;
  return { ...rest, city: address.city };
}

export async function expireUnpaid({ sql }: Deps): Promise<number> {
  return expireUnpaidOrders(sql);
}

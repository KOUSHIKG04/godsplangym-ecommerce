import crypto from 'node:crypto';
import { id } from '../../db.ts';
import { getRequestUser, json, readBody, tooManyResponse } from '../../http.ts';
import { allow, clientIp } from '../../lib/throttle.ts';
import { EMAIL_RE, PHONE_RE, PIN_RE, str } from '../../lib/validation.ts';
import { listCoupons, listProducts } from '../catalog/repo.ts';
import { updateAccount } from '../auth/repo.ts';
import { quote } from './pricing.ts';
import { canSeeOrder, orderNumber, orderView } from './orderService.ts';
import { createOrder, findTrackedOrder, getOrder, setOrderStatus, setRazorpayOrderId } from './repo.ts';
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId, RazorpayError, verifySignature } from './razorpay.ts';
import type { Order, PaymentMethod } from '../../types.ts';

const PAYMENT_WINDOW_MS = 30 * 60 * 1000;

async function pricingData() {
  const [products, coupons] = await Promise.all([listProducts(), listCoupons()]);
  return { products, coupons };
}

/** Loads an order the caller may see (owner, admin or holder of its access key). */
async function visibleOrder(req: Request, orderId: string) {
  const order = await getOrder(orderId);
  if (!order || !canSeeOrder(await getRequestUser(req), req.headers.get('x-order-key') || '', order)) return null;
  return order;
}

export async function handleOrderRoutes(req: Request, url: URL): Promise<Response | null> {
  const { pathname } = url;

  if (req.method === 'POST' && pathname === '/api/cart/quote') {
    const body = await readBody(req);
    return json(quote(await pricingData(), body?.items, body?.coupon));
  }

  if (req.method === 'POST' && pathname === '/api/orders') {
    if (!(await allow(`order:${clientIp(req)}`, 20, 60 * 60 * 1000))) return tooManyResponse();
    const body = (await readBody<Record<string, unknown>>(req)) || {};
    const rawCust = (body.customer as Record<string, unknown>) || {};
    const rawAddr = (body.address as Record<string, unknown>) || {};
    const customer = { name: str(rawCust.name, 80), email: str(rawCust.email, 120).toLowerCase(), phone: str(rawCust.phone, 15) };
    const address = {
      line1: str(rawAddr.line1, 160),
      line2: str(rawAddr.line2, 160),
      city: str(rawAddr.city, 60),
      state: str(rawAddr.state, 60),
      pincode: str(rawAddr.pincode, 6),
    };
    // Online payment only: cash on delivery is no longer offered (past COD orders still display and update normally).
    if (body.paymentMethod === 'cod') return json({ error: 'Cash on delivery is not available. Please pay online.' }, 400);
    const paymentMethod: PaymentMethod | null = body.paymentMethod === 'online' ? 'online' : null;
    const fieldErrors: Record<string, string> = {};
    if (customer.name.length < 2) fieldErrors.name = 'Enter your full name.';
    if (!EMAIL_RE.test(customer.email)) fieldErrors.email = 'Enter a valid email.';
    if (!PHONE_RE.test(customer.phone)) fieldErrors.phone = 'Enter a 10-digit mobile number.';
    if (address.line1.length < 5) fieldErrors.line1 = 'Enter your house / street address.';
    if (address.city.length < 2) fieldErrors.city = 'Enter your city.';
    if (address.state.length < 2) fieldErrors.state = 'Select your state.';
    if (!PIN_RE.test(address.pincode)) fieldErrors.pincode = 'Enter a valid 6-digit PIN code.';
    if (!paymentMethod) fieldErrors.paymentMethod = 'Choose a payment method.';
    if (Object.keys(fieldErrors).length) {
      return json({ error: 'Please fix the highlighted fields.', fieldErrors }, 400);
    }

    const q = quote(await pricingData(), body.items, body.coupon);
    if (!q.lines.length) return json({ error: 'Your cart is empty.' }, 400);
    if (q.errors.length) return json({ error: q.errors[0].error, quote: q }, 409);
    if (q.couponError) return json({ error: q.couponError, quote: q }, 400);

    const user = await getRequestUser(req);
    const now = new Date().toISOString();
    const order: Order = {
      id: id('o_'),
      number: orderNumber(),
      accessKey: crypto.randomBytes(16).toString('hex'),
      userId: user?.id || null,
      customer,
      address,
      items: q.lines.map(({ stock: _stock, ...l }) => l),
      subtotal: q.subtotal,
      discount: q.discount,
      coupon: q.coupon?.code || null,
      shipping: q.shipping,
      total: q.total,
      paymentMethod: paymentMethod!,
      paymentStatus: 'awaiting',
      status: 'pending_payment',
      history: [{ status: 'pending_payment', at: now }],
      createdAt: now,
    };
    // Stock is taken inside the same transaction; two buyers cannot get the last unit.
    const failed = await createOrder(order);
    if (failed) return json({ error: `Sorry, ${failed.outOfStock} just sold out. Please update your cart.` }, 409);

    if (user) {
      const key = JSON.stringify(address);
      const addresses = [address, ...user.addresses.filter((a) => JSON.stringify(a) !== key)].slice(0, 5);
      await updateAccount(user.id, { addresses, ...(user.phone ? {} : { phone: customer.phone }) }).catch((err) => console.error('Saving address failed:', err));
    }
    return json({ order: orderView(order), accessKey: order.accessKey }, 201);
  }

  // Step 1 of Razorpay checkout: create (or reuse) the Razorpay order for this order's total.
  const rzpMatch = /^\/api\/orders\/([^/]+)\/razorpay$/.exec(pathname);
  if (req.method === 'POST' && rzpMatch) {
    if (!(await allow(`rzp:${clientIp(req)}`, 30, 15 * 60 * 1000))) return tooManyResponse();
    if (!razorpayConfigured()) return json({ error: 'Online payment is not set up yet. Please try again later.' }, 503);
    const order = await visibleOrder(req, decodeURIComponent(rzpMatch[1]));
    if (!order) return json({ error: 'Order not found.' }, 404);
    if (order.paymentMethod !== 'online' || order.status !== 'pending_payment') {
      return json({ error: 'This order is not awaiting payment.' }, 409);
    }
    const amount = order.total * 100; // paise, always from the stored order, never from the browser
    let razorpayOrderId = order.razorpayOrderId;
    if (!razorpayOrderId) {
      try {
        const created = await createRazorpayOrder(amount, order.number, { order_id: order.id, order_number: order.number });
        razorpayOrderId = created.id;
        await setRazorpayOrderId(order.id, razorpayOrderId);
      } catch (err) {
        if (err instanceof RazorpayError) return json({ error: err.message }, err.status);
        throw err;
      }
    }
    const secondsLeft = Math.floor((Date.parse(order.createdAt) + PAYMENT_WINDOW_MS - Date.now()) / 1000);
    return json({
      keyId: razorpayKeyId(),
      razorpayOrderId,
      amount,
      currency: 'INR',
      orderNumber: order.number,
      // Close the payment window before the unpaid order is cancelled.
      timeout: Math.max(60, secondsLeft - 30),
      prefill: { name: order.customer.name, email: order.customer.email, contact: order.customer.phone },
    });
  }

  // Step 2: check the signature Razorpay gave the browser, then mark the order paid.
  const verifyMatch = /^\/api\/orders\/([^/]+)\/verify-payment$/.exec(pathname);
  if (req.method === 'POST' && verifyMatch) {
    const order = await visibleOrder(req, decodeURIComponent(verifyMatch[1]));
    if (!order) return json({ error: 'Order not found.' }, 404);
    const body = await readBody(req);
    const rzpOrderId = str(body?.razorpay_order_id, 64);
    const paymentId = str(body?.razorpay_payment_id, 64);
    const signature = str(body?.razorpay_signature, 128);
    if (!rzpOrderId || !paymentId || !signature) return json({ error: 'Payment details are missing.' }, 400);
    if (!order.razorpayOrderId || rzpOrderId !== order.razorpayOrderId || !verifySignature(rzpOrderId, paymentId, signature)) {
      return json({ error: 'Payment could not be verified. If money was deducted, it will be refunded automatically.' }, 400);
    }
    if (order.status !== 'pending_payment') {
      if (order.paymentStatus === 'paid' && order.paymentRef === paymentId) return json(orderView(order)); // already confirmed
      console.error(`Paid order ${order.number} was ${order.status} (payment ${paymentId}); needs a manual refund or restore.`);
      return json({ error: `We received your payment but order ${order.number} had already expired. Please contact us with this order number for a refund.` }, 409);
    }
    const ok = await setOrderStatus(order.id, 'confirmed', {
      note: 'Payment received',
      allowedFrom: ['pending_payment'],
      paymentStatus: 'paid',
      paymentRef: paymentId,
    });
    if (!ok) return json({ error: `We received your payment but order ${order.number} had already expired. Please contact us with this order number for a refund.` }, 409);
    return json(orderView((await getOrder(order.id))!));
  }

  const cancelMatch = /^\/api\/orders\/([^/]+)\/cancel$/.exec(pathname);
  if (req.method === 'POST' && cancelMatch) {
    const order = await visibleOrder(req, decodeURIComponent(cancelMatch[1]));
    if (!order) return json({ error: 'Order not found.' }, 404);
    const ok = ['pending_payment', 'confirmed'].includes(order.status) && await setOrderStatus(order.id, 'cancelled', {
      note: 'Cancelled by customer',
      allowedFrom: ['pending_payment', 'confirmed'],
      restock: true,
      ...(order.paymentStatus === 'paid' ? { paymentStatus: 'refund_initiated' as const } : {}),
    });
    if (!ok) return json({ error: 'This order has already been packed and can no longer be cancelled.' }, 409);
    return json(orderView((await getOrder(order.id))!));
  }

  const detailMatch = /^\/api\/orders\/([^/]+)$/.exec(pathname);
  if (req.method === 'GET' && detailMatch) {
    const order = await visibleOrder(req, decodeURIComponent(detailMatch[1]));
    if (!order) return json({ error: 'Order not found.' }, 404);
    return json(orderView(order));
  }

  if (req.method === 'GET' && pathname === '/api/track') {
    if (!(await allow(`track:${clientIp(req)}`, 30, 15 * 60 * 1000))) return tooManyResponse();
    const number = str(url.searchParams.get('order'), 30).toUpperCase();
    const phone = str(url.searchParams.get('phone'), 15);
    const order = number && phone ? await findTrackedOrder(number, phone) : null;
    if (!order) return json({ error: 'No order matches that order number and phone.' }, 404);
    const { customer: _c, address, accessKey: _a, userId: _u, razorpayOrderId: _r, ...rest } = order;
    return json({ ...rest, city: address.city });
  }

  return null;
}

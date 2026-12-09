import crypto from 'node:crypto';
import { expireUnpaidOrders } from './repo.ts';
import type { Order, OrderStatus, OrderView, User } from '../../types.ts';

export const STATUSES: OrderStatus[] = ['pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

export function orderNumber(): string {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `GP-${ymd}-${crypto.randomInt(1000, 9999)}`;
}

/** What the customer sees: no access key, no gateway ids. */
export function orderView(o: Order): OrderView {
  const { accessKey: _accessKey, ...rest } = o;
  if ('razorpayOrderId' in rest) delete (rest as { razorpayOrderId?: unknown }).razorpayOrderId;
  return rest;
}

export function canSeeOrder(user: User | null, orderKeyHeader: string, order: Order): boolean {
  if (user && (user.role === 'admin' || order.userId === user.id)) return true;
  const key = Buffer.from(String(orderKeyHeader || ''));
  const want = Buffer.from(String(order.accessKey || ''));
  return key.length > 0 && key.length === want.length && crypto.timingSafeEqual(key, want);
}

// Unpaid online orders hold stock for 30 minutes, then are cancelled and restocked (in SQL).
export async function expireUnpaid(): Promise<void> {
  await expireUnpaidOrders();
}

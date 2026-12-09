// Razorpay Standard Checkout, server side. The key secret stays here: the
// browser only ever gets the key id and the Razorpay order id.
import crypto from 'node:crypto';
import Razorpay from 'razorpay';

let client: Razorpay | null = null;

export function razorpayKeyId(): string {
  return process.env.RAZORPAY_KEY_ID || '';
}

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function rzp(): Razorpay {
  client ||= new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  return client;
}

export class RazorpayError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Creates a Razorpay order for `amountPaise` (minimum 100). Throws RazorpayError (401 on bad keys, 500 otherwise). */
export async function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<{ id: string; amount: number; currency: string }> {
  if (!Number.isInteger(amountPaise) || amountPaise < 100) throw new RazorpayError('Amount must be at least ₹1.', 400);
  try {
    const order = await rzp().orders.create({ amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40), notes });
    return { id: order.id, amount: Number(order.amount), currency: order.currency };
  } catch (err) {
    const e = err as { statusCode?: number; error?: { description?: string } };
    console.error('Razorpay order failed:', e.statusCode, e.error?.description || err);
    if (e.statusCode === 401) throw new RazorpayError('Payment gateway authentication failed. Please contact the store.', 401);
    throw new RazorpayError('Could not start the payment. Please try again.', 500);
  }
}

/** Checks the checkout signature: HMAC-SHA256(order_id + "|" + payment_id, key secret). */
export function verifySignature(razorpayOrderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${razorpayOrderId}|${paymentId}`).digest('hex'));
  const given = Buffer.from(String(signature));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

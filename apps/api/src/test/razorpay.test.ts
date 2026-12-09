import { describe, expect, test } from 'bun:test';
import crypto from 'node:crypto';
import { verifySignature } from '../features/orders/razorpay.ts';

describe('Razorpay signature check', () => {
  process.env.RAZORPAY_KEY_SECRET = 'test_secret_for_unit_tests';
  const sign = (orderId: string, paymentId: string) =>
    crypto.createHmac('sha256', 'test_secret_for_unit_tests').update(`${orderId}|${paymentId}`).digest('hex');

  test('accepts the signature Razorpay would send', () => {
    expect(verifySignature('order_ABC', 'pay_123', sign('order_ABC', 'pay_123'))).toBe(true);
  });

  test('rejects a signature for another order or payment', () => {
    expect(verifySignature('order_ABC', 'pay_999', sign('order_ABC', 'pay_123'))).toBe(false);
    expect(verifySignature('order_XYZ', 'pay_123', sign('order_ABC', 'pay_123'))).toBe(false);
  });

  test('rejects empty or malformed signatures', () => {
    expect(verifySignature('order_ABC', 'pay_123', '')).toBe(false);
    expect(verifySignature('order_ABC', 'pay_123', 'not-hex')).toBe(false);
  });
});

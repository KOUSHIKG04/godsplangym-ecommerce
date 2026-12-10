import { describe, expect, test } from "bun:test";
import { checkoutSignature, createGateway } from "../src/lib/razorpay.ts";
import { createLogger } from "../src/lib/logger.ts";

describe("Razorpay signature check", () => {
  const secret = "test_secret_for_unit_tests";
  const gateway = createGateway(
    { RAZORPAY_KEY_ID: "rzp_test_abcdefgh12", RAZORPAY_KEY_SECRET: secret },
    createLogger("silent"),
  )!;
  const sign = (orderId: string, paymentId: string) =>
    checkoutSignature(secret, orderId, paymentId);

  test("accepts the signature Razorpay would send", () => {
    expect(gateway.verifySignature("order_ABC", "pay_123", sign("order_ABC", "pay_123"))).toBe(
      true,
    );
  });

  test("rejects a signature for another order or payment", () => {
    expect(gateway.verifySignature("order_ABC", "pay_999", sign("order_ABC", "pay_123"))).toBe(
      false,
    );
    expect(gateway.verifySignature("order_XYZ", "pay_123", sign("order_ABC", "pay_123"))).toBe(
      false,
    );
  });

  test("rejects empty or malformed signatures", () => {
    expect(gateway.verifySignature("order_ABC", "pay_123", "")).toBe(false);
    expect(gateway.verifySignature("order_ABC", "pay_123", "not-hex")).toBe(false);
  });

  test("no keys means no gateway", () => {
    expect(
      createGateway(
        { RAZORPAY_KEY_ID: undefined, RAZORPAY_KEY_SECRET: undefined },
        createLogger("silent"),
      ),
    ).toBeNull();
  });
});

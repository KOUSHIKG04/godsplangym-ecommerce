// Razorpay Standard Checkout, server side. The key secret stays here: the browser only ever gets
// the key id and the Razorpay order id.
import { createHmac } from "node:crypto";
import Razorpay from "razorpay";
import type { Config } from "../config.ts";
import { safeEqual } from "./crypto.ts";
import { AppError } from "./errors.ts";
import type { Logger } from "./logger.ts";

export interface PaymentGateway {
  keyId: string;
  /** Creates an order for `amountPaise` (100 or more). Throws AppError when Razorpay refuses. */
  createOrder(
    amountPaise: number,
    receipt: string,
    notes: Record<string, string>,
  ): Promise<{ id: string }>;
  /** Checks HMAC-SHA256(order_id + "|" + payment_id) against the signature Razorpay sent. */
  verifySignature(razorpayOrderId: string, paymentId: string, signature: string): boolean;
}

export function checkoutSignature(
  secret: string,
  razorpayOrderId: string,
  paymentId: string,
): string {
  return createHmac("sha256", secret).update(`${razorpayOrderId}|${paymentId}`).digest("hex");
}

export function createGateway(
  config: Pick<Config, "RAZORPAY_KEY_ID" | "RAZORPAY_KEY_SECRET">,
  log: Logger,
): PaymentGateway | null {
  const keyId = config.RAZORPAY_KEY_ID;
  const secret = config.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return null;
  const client = new Razorpay({ key_id: keyId, key_secret: secret });
  return {
    keyId,
    async createOrder(amountPaise, receipt, notes) {
      if (!Number.isInteger(amountPaise) || amountPaise < 100) {
        throw new AppError(400, "bad_request", "Amount must be at least ₹1.");
      }
      try {
        const order = await client.orders.create({
          amount: amountPaise,
          currency: "INR",
          receipt: receipt.slice(0, 40),
          notes,
        });
        return { id: order.id };
      } catch (error) {
        const e = error as { statusCode?: number };
        log.error("razorpay order failed", { status: e.statusCode });
        if (e.statusCode === 401) {
          throw new AppError(
            502,
            "gateway_auth",
            "Payment gateway authentication failed. Please contact the store.",
          );
        }
        throw new AppError(502, "gateway", "Could not start the payment. Please try again.");
      }
    },
    verifySignature(razorpayOrderId, paymentId, signature) {
      return safeEqual(checkoutSignature(secret, razorpayOrderId, paymentId), signature);
    },
  };
}

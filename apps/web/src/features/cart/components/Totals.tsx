"use client";
import { inr } from "../../../shared/lib/format.ts";
import type { CartQuote } from "../../../shared/types.ts";

export function Totals({ quote }: { quote: CartQuote }) {
  return (
    <>
      <div className="sum-row">
        <span>Subtotal</span>
        <b>{inr(quote.subtotal)}</b>
      </div>
      {quote.savings > 0 && (
        <div className="sum-row">
          <span>You save on MRP</span>
          <b className="save">{inr(quote.savings)}</b>
        </div>
      )}
      {quote.discount > 0 && (
        <div className="sum-row">
          <span>Coupon ({quote.coupon?.code})</span>
          <b className="save">−{inr(quote.discount)}</b>
        </div>
      )}
      <div className="sum-row">
        <span>Shipping</span>
        <b>{quote.shipping ? inr(quote.shipping) : "FREE"}</b>
      </div>
      <div className="sum-row total">
        <span>Total</span>
        <b>{inr(quote.total)}</b>
      </div>
      <small className="muted">Prices include GST.</small>
    </>
  );
}

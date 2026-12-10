"use client";
import { useState } from "react";
import Icon from "../../../shared/ui/Icon.tsx";
import { useCart } from "../CartContext.tsx";

export function CouponBox() {
  const cart = useCart();
  const [code, setCode] = useState("");
  const { quote } = cart;
  const apply = () => {
    if (code.trim()) cart.applyCoupon(code.trim().toUpperCase());
  };
  if (quote.coupon) {
    return (
      <div className="applied">
        <span>
          <Icon name="tag" size={14} /> <b>{quote.coupon.code}</b> — {quote.coupon.description}
        </span>
        <button type="button" className="remove-btn" onClick={() => cart.applyCoupon("")}>
          Remove
        </button>
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="coupon">
        <label className="sr-only" htmlFor="coupon">
          Coupon code
        </label>
        <input
          id="coupon"
          className="input"
          placeholder="Coupon code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply();
            }
          }}
        />
        <button type="button" className="btn btn--outline-gold btn--sm" onClick={apply}>
          Apply
        </button>
      </div>
      {cart.coupon && quote.couponError && (
        <small style={{ color: "#ff8a8d" }}>{quote.couponError}</small>
      )}
      <small className="muted">
        Try <b className="gold">GODSPLAN10</b> for 10% off, or <b className="gold">FIRSTGAIN</b> for
        ₹200 off above ₹1,999.
      </small>
    </div>
  );
}

"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { CartLines } from "../components/CartDrawer.tsx";
import { CouponBox } from "../components/CouponBox.tsx";
import { Totals } from "../components/Totals.tsx";
import { useCart } from "../CartContext.tsx";

export default function Cart() {
  const cart = useCart();
  const router = useRouter();
  useEffect(() => {
    document.title = "Your cart — Gods Plan Supplement";
  }, []);

  if (!cart.count) {
    return (
      <div className="container empty" style={{ minHeight: "50vh" }}>
        <Icon name="bag" size={56} />
        <h2>YOUR CART IS EMPTY</h2>
        <p className="muted">Looks like you haven’t added anything yet.</p>
        <Link href="/shop" className="btn btn--gold">
          Start shopping
        </Link>
      </div>
    );
  }
  return (
    <>
      <div className="page-head">
        <div className="container">
          <h1>YOUR CART</h1>
        </div>
      </div>
      <div className="container cart-layout">
        <div>
          {cart.quote.errors.map((e) => (
            <p key={e.variantId} className="form-error" style={{ marginTop: 12 }}>
              {e.error}
            </p>
          ))}
          <CartLines />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: 20,
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <Link href="/shop" className="link-gold">
              ← Continue shopping
            </Link>
            <button className="remove-btn" onClick={cart.clear}>
              Empty cart
            </button>
          </div>
        </div>
        <aside className="panel summary">
          <h2>ORDER SUMMARY</h2>
          <div style={{ display: "grid", gap: 16 }}>
            <CouponBox />
            <div>
              <Totals quote={cart.quote} />
            </div>
            <button
              className="btn btn--gold btn--block"
              disabled={cart.pricing || !cart.quote.lines.length}
              onClick={() => router.push("/checkout")}
            >
              Proceed to checkout
            </button>
            <div className="mini-trust" style={{ gridTemplateColumns: "1fr", padding: "12px 0" }}>
              <div>
                <Icon name="shield" size={18} />
                Secure checkout · 100% authentic
              </div>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

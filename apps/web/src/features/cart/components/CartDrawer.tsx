"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { useCart } from "../CartContext.tsx";
import { inr } from "../../../shared/lib/format.ts";
import { productImg } from "../../../shared/lib/images.ts";

export function Qty({
  value,
  onChange,
  max = 10,
  small,
}: {
  value: number;
  onChange: (next: number) => void;
  max?: number;
  small?: boolean;
}) {
  return (
    <div className={`qty ${small ? "qty--sm" : ""}`}>
      <button type="button" onClick={() => onChange(value - 1)} aria-label="Decrease quantity">
        <Icon name="minus" size={16} />
      </button>
      <span aria-live="polite">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="Increase quantity"
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

export function CartLines({ compact }: { compact?: boolean }) {
  const cart = useCart();
  return cart.quote.lines.map((l) => (
    <div className="line" key={`${l.productId}:${l.variantId}`}>
      <Link
        href={`/product/${l.slug}?v=${l.variantId}`}
        className="line__img"
        onClick={() => cart.setOpen(false)}
      >
        <img {...productImg(l.image, "96px")} alt="" decoding="async" />
      </Link>
      <div>
        <div className="line__name">{l.name}</div>
        <div className="line__meta">
          {l.variant}
          {l.flavor ? ` · ${l.flavor}` : ""}
          {compact ? "" : ` · ${inr(l.price)} each`}
        </div>
        <Qty
          small
          value={l.qty}
          max={Math.min(10, l.stock)}
          onChange={(q) => cart.setQty(l.productId, l.variantId, q)}
        />
      </div>
      <div className="line__right">
        <b>{inr(l.lineTotal)}</b>
        {l.mrp > l.price && (
          <s className="muted" style={{ fontSize: 12 }}>
            {inr(l.mrp * l.qty)}
          </s>
        )}
        <button className="remove-btn" onClick={() => cart.remove(l.productId, l.variantId)}>
          Remove
        </button>
      </div>
    </div>
  ));
}

export default function CartDrawer() {
  const cart = useCart();
  const router = useRouter();
  const pathname = usePathname();
  const { open, setOpen, quote, count } = cart;

  useEffect(() => {
    setOpen(false);
  }, [pathname, setOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, setOpen]);

  if (!open) return null;
  return (
    <>
      <div className="drawer-backdrop" onClick={() => setOpen(false)} />
      <aside
        className="drawer drawer--right"
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
      >
        <div className="drawer__head">
          <h2 className="display" style={{ fontSize: 30 }}>
            YOUR CART <span className="gold">({count})</span>
          </h2>
          <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close cart">
            <Icon name="x" />
          </button>
        </div>
        <div className="drawer__body">
          {count === 0 ? (
            <div className="empty" style={{ padding: "60px 0" }}>
              <Icon name="bag" size={48} />
              <h2>YOUR CART IS EMPTY</h2>
              <p className="muted">Fuel the plan — start with our bestsellers.</p>
              <button
                className="btn btn--gold"
                onClick={() => {
                  setOpen(false);
                  router.push("/shop");
                }}
              >
                Shop now
              </button>
            </div>
          ) : (
            <>
              {quote.errors.map((e) => (
                <p key={e.variantId} className="form-error" style={{ marginTop: 12 }}>
                  {e.error}
                </p>
              ))}
              <CartLines compact />
            </>
          )}
        </div>
        {count > 0 && (
          <div className="drawer__foot">
            <div className="sum-row">
              <span>Subtotal</span>
              <b>{inr(quote.subtotal)}</b>
            </div>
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
            <button className="btn btn--gold btn--block" onClick={() => router.push("/checkout")}>
              Checkout
            </button>
            <button className="btn btn--outline btn--block" onClick={() => router.push("/cart")}>
              View cart
            </button>
          </div>
        )}
      </aside>
    </>
  );
}

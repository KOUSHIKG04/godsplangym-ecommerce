"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { useToast } from "../../../shared/ui/Toast.tsx";
import { api } from "../../../shared/api/client.ts";
import { inr } from "../../../shared/lib/format.ts";
import { PAYMENT_LABEL, STATUS_LABEL } from "../../../shared/lib/orderLabels.ts";
import { Timeline } from "../components/Timeline.tsx";
import { useOrder, useOrderAction } from "../queries.ts";
import type { Order as OrderModel } from "../../../shared/types.ts";
import { productImg } from "../../../shared/lib/images.ts";

export default function Order() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const toast = useToast();
  const query = useOrder(id);
  const order = query.data;
  const error = query.error ? query.error.message || "Order not found." : "";
  const cancelOrder = useOrderAction(id, () =>
    api<OrderModel>(`/orders/${id}/cancel`, { method: "POST", orderId: id }),
  );
  const busy = cancelOrder.isPending;
  useEffect(() => {
    if (order) document.title = `Order ${order.number} — Gods Plan Supplement`;
  }, [order]);

  if (error)
    return (
      <div className="container empty">
        <h2>ORDER NOT FOUND</h2>
        <p className="muted">
          {error} If you placed it as a guest, use{" "}
          <Link className="gold" href="/track">
            Track order
          </Link>
          .
        </p>
      </div>
    );
  if (!order)
    return (
      <div className="container" style={{ paddingTop: 56, paddingBottom: 56 }}>
        <div className="skeleton" style={{ height: 500 }} />
      </div>
    );

  const placed = params.get("placed") === "1";
  const failed = order.paymentStatus === "failed";
  const cancelled = order.status === "cancelled";

  const cancel = async () => {
    if (!window.confirm("Cancel this order? Items go back to stock and any payment is refunded."))
      return;
    try {
      await cancelOrder.mutateAsync();
      toast("Order cancelled.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to cancel.", "error");
    }
  };

  return (
    <div
      className="container"
      style={{ paddingTop: 56, paddingBottom: 96, display: "grid", gap: 28 }}
    >
      <div style={{ display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
        {placed && !failed && !cancelled && (
          <span className="success-mark">
            <Icon name="check" size={36} stroke={3} />
          </span>
        )}
        <div>
          <span className="eyebrow">{placed && !failed ? "Thank you" : "Order details"}</span>
          <h1 className="display" style={{ fontSize: "clamp(40px,5vw,64px)", marginTop: 6 }}>
            {failed
              ? "PAYMENT FAILED"
              : cancelled
                ? "ORDER CANCELLED"
                : placed
                  ? "YOUR ORDER IS CONFIRMED"
                  : `ORDER ${order.number}`}
          </h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Order <b className="gold">{order.number}</b> · placed{" "}
            {new Date(order.createdAt).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            {placed && !failed && !cancelled && (
              <> · A confirmation is on its way to {order.customer.email}</>
            )}
          </p>
        </div>
      </div>

      {failed && (
        <p className="form-error">
          Your payment did not go through, so the order was cancelled and nothing was charged. Your
          items are back in stock — you can{" "}
          <Link className="gold" href="/shop">
            order again
          </Link>
          .
        </p>
      )}

      <div className="cart-layout" style={{ padding: 0 }}>
        <div style={{ display: "grid", gap: 24 }}>
          <section className="panel">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 18,
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <h2 style={{ margin: 0 }}>STATUS</h2>
              <span className={`status-pill ${order.status}`}>{STATUS_LABEL[order.status]}</span>
            </div>
            {!cancelled && order.status !== "pending_payment" && <Timeline status={order.status} />}
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: "20px 0 0",
                display: "grid",
                gap: 6,
                fontSize: 13,
              }}
              className="muted"
            >
              {[...order.history].reverse().map((h, i) => (
                <li key={i}>
                  {new Date(h.at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  — {STATUS_LABEL[h.status]}
                  {h.note ? ` (${h.note})` : ""}
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>ITEMS</h2>
            {order.items.map((l) => (
              <div className="line" key={l.variantId}>
                <Link href={`/product/${l.slug}?v=${l.variantId}`} className="line__img">
                  <img {...productImg(l.image, "96px")} alt="" decoding="async" />
                </Link>
                <div>
                  <div className="line__name">{l.name}</div>
                  <div className="line__meta">
                    {l.variant} · Qty {l.qty} · {inr(l.price)} each
                  </div>
                </div>
                <div className="line__right">
                  <b>{inr(l.lineTotal)}</b>
                </div>
              </div>
            ))}
          </section>
        </div>
        <aside className="panel summary" style={{ display: "grid", gap: 18 }}>
          <div>
            <h3>PAYMENT</h3>
            <div className="sum-row">
              <span>Subtotal</span>
              <b>{inr(order.subtotal)}</b>
            </div>
            {order.discount > 0 && (
              <div className="sum-row">
                <span>Coupon ({order.coupon})</span>
                <b className="save">−{inr(order.discount)}</b>
              </div>
            )}
            <div className="sum-row">
              <span>Shipping</span>
              <b>{order.shipping ? inr(order.shipping) : "FREE"}</b>
            </div>
            <div className="sum-row total">
              <span>Total</span>
              <b>{inr(order.total)}</b>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>
              {order.paymentMethod === "cod" ? "Cash on delivery" : "Paid online"} ·{" "}
              {PAYMENT_LABEL[order.paymentStatus]}
              {order.paymentRef ? ` · Ref ${order.paymentRef}` : ""}
            </p>
          </div>
          <div>
            <h3>DELIVERING TO</h3>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7 }}>
              <b>{order.customer.name}</b>
              <br />
              {order.address?.line1}
              {order.address?.line2 ? `, ${order.address.line2}` : ""}
              <br />
              {order.address?.city}, {order.address?.state} {order.address?.pincode}
              <br />
              +91 {order.customer.phone}
            </p>
          </div>
          {order.status === "pending_payment" && (
            <Link href={`/pay/${order.id}`} className="btn btn--gold btn--block">
              Complete payment
            </Link>
          )}
          {["pending_payment", "confirmed"].includes(order.status) && (
            <button className="btn btn--outline btn--block" disabled={busy} onClick={cancel}>
              Cancel order
            </button>
          )}
          <Link href="/shop" className="btn btn--outline-gold btn--block">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}

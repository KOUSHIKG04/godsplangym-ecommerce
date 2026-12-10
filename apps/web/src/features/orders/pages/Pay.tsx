"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { api } from "../../../shared/api/client.ts";
import { inr } from "../../../shared/lib/format.ts";
import type { Order } from "../../../shared/types.ts";
import type { RazorpayCheckout } from "@gods-plan/shared";
import { useOrder, useOrderAction } from "../queries.ts";

// Razorpay Standard Checkout. The API creates the Razorpay order from the stored
// order total and verifies the payment signature; the key secret never reaches here.

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", cb: (res: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const CHECKOUT_JS = "https://checkout.razorpay.com/v1/checkout.js";
let scriptLoading: Promise<void> | null = null;

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  scriptLoading ||= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CHECKOUT_JS;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptLoading = null;
      s.remove();
      reject(new Error("Could not load the payment window. Check your connection and try again."));
    };
    document.body.appendChild(s);
  });
  return scriptLoading;
}

export default function Pay() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const query = useOrder(id);
  const order = query.data;
  const loadError = query.error ? query.error.message || "Unable to load order." : "";
  const verify = useOrderAction(id, (res: RazorpaySuccess) =>
    api<Order>(`/orders/${id}/verify-payment`, { method: "POST", body: res, orderId: id }),
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Secure payment — Gods Plan Supplement";
    loadCheckout().catch(() => {}); // warm up; errors are shown when paying
  }, [id]);

  const pay = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await loadCheckout();
      const s = await api<RazorpayCheckout>(`/orders/${id}/razorpay`, {
        method: "POST",
        orderId: id,
      });
      if (!window.Razorpay) throw new Error("Could not load the payment window. Please try again.");
      const rzp = new window.Razorpay({
        key: s.keyId,
        order_id: s.razorpayOrderId,
        amount: s.amount,
        currency: s.currency,
        name: "Gods Plan Supplement",
        description: `Order ${s.orderNumber}`,
        prefill: s.prefill,
        timeout: s.timeout,
        theme: { color: "#D4A537" },
        handler: async (res: RazorpaySuccess) => {
          setBusy(true);
          setNotice("Confirming your payment…");
          try {
            await verify.mutateAsync(res);
            router.replace(`/order/${id}?placed=1`);
          } catch (e) {
            setNotice("");
            setError(e instanceof Error ? e.message : "Payment could not be verified.");
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setNotice(
              "Payment cancelled. Your order is held for 30 minutes, so you can try again.",
            );
          },
        },
      });
      rzp.on("payment.failed", (res) => {
        setError(
          res.error?.description || "Payment failed. You can try again with another method.",
        );
      });
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the payment.");
      setBusy(false);
    }
  };

  if (loadError)
    return (
      <div className="container empty">
        <h2>PAYMENT UNAVAILABLE</h2>
        <p className="muted">{loadError}</p>
        <Link href="/" className="btn btn--gold">
          Go home
        </Link>
      </div>
    );
  if (!order)
    return (
      <div className="container gateway">
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  if (order.status !== "pending_payment") {
    return (
      <div className="container empty">
        <h2>NOTHING TO PAY</h2>
        <p className="muted">
          Order {order.number} is {order.status.replace("_", " ")}.
        </p>
        <Link href={`/order/${id}`} className="btn btn--gold">
          View order
        </Link>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="gateway">
        <div className="gateway__head">
          <small style={{ fontWeight: 700, letterSpacing: "0.16em" }}>SECURE PAYMENT</small>
          <b>{inr(order.total)}</b>
          <span>Order {order.number}</span>
        </div>
        <div
          className="panel"
          style={{ borderTop: 0, borderRadius: "0 0 4px 4px", display: "grid", gap: 18 }}
        >
          <div className="form-ok" style={{ display: "flex", gap: 10 }}>
            <Icon name="shield" size={18} />
            <span>
              Pay with UPI, card, net banking or wallet through Razorpay. We never see your card or
              bank details.
            </span>
          </div>
          {error && (
            <p className="form-error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
          {notice && (
            <p className="muted" role="status" style={{ margin: 0 }}>
              {notice}
            </p>
          )}
          <button className="btn btn--gold btn--block" disabled={busy} onClick={pay}>
            {busy ? <span className="spinner" /> : `Pay ${inr(order.total)} securely`}
          </button>
          <small className="muted" style={{ textAlign: "center" }}>
            Unpaid orders are cancelled after 30 minutes and the items go back to stock.
          </small>
        </div>
      </div>
    </div>
  );
}

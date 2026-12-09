'use client';
import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { useAuth } from "../AuthContext.tsx";
import { useToast } from "../../../shared/ui/Toast.tsx";
import { api } from "../../../shared/api/client.ts";
import { inr } from "../../../shared/lib/format.ts";
import { STATUS_LABEL } from "../../../shared/lib/orderLabels.ts";
import type { Order, User } from "../../../shared/types.ts";

function AuthForms() {
  const auth = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  // Sign-up is by mobile number; log-in accepts a mobile number or (for admin) an email.
  const [f, setF] = useState({ name: "", login: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({
      ...x,
      [k]:
        k === "phone"
          ? e.target.value.replace(/\D/g, "").slice(0, 10)
          : e.target.value,
    }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "login") await auth.login(f.login.trim(), f.password);
      else await auth.register({ name: f.name, phone: f.phone, password: f.password });
      const next = params.get("next");
      if (next && next.startsWith("/")) router.push(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    }
    setBusy(false);
  };

  return (
    <div
      className="container"
      style={{ paddingTop: 56, paddingBottom: 96, maxWidth: 520 }}
    >
      <form
        className="panel"
        onSubmit={submit}
        style={{ display: "grid", gap: 16 }}
      >
        <div className="tabs">
          <button
            type="button"
            className={`tab ${mode === "login" ? "is-active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            LOG IN
          </button>
          <button
            type="button"
            className={`tab ${mode === "register" ? "is-active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            CREATE ACCOUNT
          </button>
        </div>
        <h2 style={{ marginBottom: 0 }}>
          {mode === "login" ? "WELCOME BACK" : "JOIN THE PLAN"}
        </h2>
        {mode === "register" && (
          <>
            <div className="field">
              <label htmlFor="a-name">Full name</label>
              <input
                id="a-name"
                className="input"
                required
                autoComplete="name"
                value={f.name}
                onChange={set("name")}
              />
            </div>
            <div className="field">
              <label htmlFor="a-phone">Mobile number</label>
              <input
                id="a-phone"
                className="input"
                type="tel"
                inputMode="numeric"
                required
                pattern="[6-9][0-9]{9}"
                title="10-digit Indian mobile number"
                autoComplete="tel-national"
                value={f.phone}
                onChange={set("phone")}
              />
            </div>
          </>
        )}
        {mode === "login" && (
          <div className="field">
            <label htmlFor="a-login">Mobile number</label>
            <input
              id="a-login"
              className="input"
              required
              autoComplete="username"
              value={f.login}
              onChange={set("login")}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor="a-pw">Password</label>
          <input
            id="a-pw"
            type="password"
            className="input"
            required
            minLength={mode === "register" ? 8 : undefined}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            value={f.password}
            onChange={set("password")}
          />
          {mode === "register" && (
            <small className="muted">At least 8 characters.</small>
          )}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn--gold btn--block" disabled={busy}>
          {busy ? (
            <span className="spinner" />
          ) : mode === "login" ? (
            "Log in"
          ) : (
            "Create account"
          )}
        </button>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Placed an order as a guest?{" "}
          <Link href="/track" className="gold">
            Track it here
          </Link>
          .
        </p>
      </form>
    </div>
  );
}

export default function Account() {
  const { user, ready, setUser, logout } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [profile, setProfile] = useState({ name: "", phone: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = "My account — Gods Plan Supplement";
  }, []);
  useEffect(() => {
    if (!user) return;
    setProfile({ name: user.name, phone: user.phone || "" });
    api<Order[]>("/me/orders")
      .then(setOrders)
      .catch(() => setOrders([]));
  }, [user]);

  if (!ready)
    return (
      <div className="container" style={{ padding: 56 }}>
        <div className="skeleton" style={{ height: 300 }} />
      </div>
    );
  if (!user)
    return (
      <>
        <div className="page-head">
          <div className="container">
            <span className="eyebrow">Account</span>
            <h1>LOG IN OR SIGN UP</h1>
          </div>
        </div>
        <AuthForms />
      </>
    );

  return (
    <>
      <div className="page-head">
        <div
          className="container"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <span className="eyebrow">My account</span>
            <h1>HI, {user.name.split(" ")[0].toUpperCase()}</h1>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {user.role === "admin" && (
              <Link href="/admin" className="btn btn--gold btn--sm">
                Admin dashboard
              </Link>
            )}
            <button
              className="btn btn--outline btn--sm"
              onClick={() => {
                logout();
                toast("Logged out.");
              }}
            >
              <Icon name="logout" size={14} /> Log out
            </button>
          </div>
        </div>
      </div>
      <div className="container cart-layout">
        <section className="panel">
          <h2>MY ORDERS</h2>
          {orders === null ? (
            <div className="skeleton" style={{ height: 160 }} />
          ) : orders.length === 0 ? (
            <div className="empty" style={{ padding: 40 }}>
              <Icon name="package" size={40} />
              <p className="muted">No orders yet.</p>
              <Link href="/shop" className="btn btn--gold">
                Start shopping
              </Link>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Date</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <b>{o.number}</b>
                      </td>
                      <td>
                        {new Date(o.createdAt).toLocaleDateString("en-IN")}
                      </td>
                      <td>{o.items.reduce((s, i) => s + i.qty, 0)}</td>
                      <td>{inr(o.total)}</td>
                      <td>
                        <span className={`status-pill ${o.status}`}>
                          {STATUS_LABEL[o.status]}
                        </span>
                      </td>
                      <td>
                        <Link href={`/order/${o.id}`} className="gold">
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside style={{ display: "grid", gap: 20 }}>
          <form
            className="panel"
            style={{ display: "grid", gap: 14 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const r = await api<{ user: User }>("/me", {
                  method: "PATCH",
                  body: profile,
                });
                setUser(r.user);
                toast("Profile saved.");
              } catch (err) {
                toast(
                  err instanceof Error
                    ? err.message
                    : "Failed to save profile.",
                  "error",
                );
              }
              setSaving(false);
            }}
          >
            <h3>PROFILE</h3>
            <div className="field">
              <label htmlFor="p-name">Name</label>
              <input
                id="p-name"
                className="input"
                value={profile.name}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, name: e.target.value }))
                }
              />
            </div>
            {user.email && (
              <div className="field">
                <label>Email</label>
                <input className="input" value={user.email} disabled />
              </div>
            )}
            <div className="field">
              <label htmlFor="p-phone">Mobile</label>
              <input
                id="p-phone"
                className="input"
                inputMode="numeric"
                value={profile.phone}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                  }))
                }
              />
            </div>
            <button
              className="btn btn--outline-gold btn--sm"
              disabled={saving}
              style={{ justifySelf: "start" }}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </form>
          <div className="panel">
            <h3>SAVED ADDRESSES</h3>
            {user.addresses?.length ? (
              user.addresses.map((a, i) => (
                <p
                  key={i}
                  style={{
                    fontSize: 13,
                    margin: "0 0 12px",
                    display: "flex",
                    gap: 8,
                  }}
                >
                  <Icon name="pin" size={16} className="gold" />
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state}{" "}
                  {a.pincode}
                </p>
              ))
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                Addresses you use at checkout are saved here.
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

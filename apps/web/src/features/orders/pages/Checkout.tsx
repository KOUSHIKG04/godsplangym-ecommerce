"use client";
import { useEffect } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { input, output } from "zod";
import { checkoutSchema, type PlacedOrder } from "@gods-plan/shared";
import { applyServerErrors, digits } from "../../../shared/lib/forms.ts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "../../../shared/ui/Icon.tsx";
import { CouponBox, Totals, useCart } from "../../cart/index.ts";
import { useAuth } from "../../account/index.ts";
import { useToast } from "../../../shared/ui/Toast.tsx";
import { api, rememberOrderKey } from "../../../shared/api/client.ts";
import { inr } from "../../../shared/lib/format.ts";
import { STATES } from "../../../shared/lib/validation.ts";
import { productImg } from "../../../shared/lib/images.ts";

// The form holds what the API's checkout schema checks, minus the cart, which comes from useCart.
const formSchema = checkoutSchema.omit({ items: true, coupon: true });
type FormInput = input<typeof formSchema>;
type FormOutput = output<typeof formSchema>;
type FieldName =
  | "customer.name"
  | "customer.email"
  | "customer.phone"
  | "address.line1"
  | "address.line2"
  | "address.city"
  | "address.state"
  | "address.pincode";

const blank: FormInput = {
  customer: { name: "", email: "", phone: "" },
  address: { line1: "", line2: "", city: "", state: "", pincode: "" },
  paymentMethod: "online",
};

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <span className="field-error" id={`${id}-err`}>
          {error}
        </span>
      )}
    </div>
  );
}

export default function Checkout() {
  const cart = useCart();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(formSchema),
    defaultValues: blank,
  });
  const { errors, isSubmitting: busy } = form.formState;
  const pay = form.watch("paymentMethod");
  const formError =
    errors.root?.message ??
    (Object.keys(errors).length ? "Please fix the highlighted fields." : "");
  const { quote } = cart;

  useEffect(() => {
    document.title = "Checkout — Gods Plan Supplement";
  }, []);
  useEffect(() => {
    if (!user) return;
    const { customer, address } = form.getValues();
    const saved = user.addresses?.[0];
    form.reset({
      ...form.getValues(),
      customer: {
        name: customer.name || user.name,
        email: customer.email || user.email,
        phone: customer.phone || user.phone || "",
      },
      address: address.line1 || !saved ? address : saved,
    });
  }, [user, form]);

  const errorFor = (name: FieldName) =>
    name
      .split(".")
      .reduce<unknown>((e, k) => (e as Record<string, unknown> | undefined)?.[k], errors) as
      { message?: string } | undefined;
  const idFor = (name: FieldName) => `co-${name.split(".")[1]}`;
  const input = (
    name: FieldName,
    props: InputHTMLAttributes<HTMLInputElement> = {},
    onlyDigits?: number,
  ) => (
    <input
      id={idFor(name)}
      className="input"
      aria-invalid={!!errorFor(name)}
      aria-describedby={errorFor(name) ? `${idFor(name)}-err` : undefined}
      {...props}
      {...form.register(name)}
      onInput={
        onlyDigits
          ? (e) => {
              e.currentTarget.value = digits(onlyDigits)(e.currentTarget.value);
            }
          : undefined
      }
    />
  );

  const placeOrder = useMutation({
    mutationFn: (values: FormOutput) =>
      api<PlacedOrder>("/orders", {
        method: "POST",
        body: { ...values, items: cart.items, coupon: cart.coupon || undefined },
      }),
  });

  const submit = form.handleSubmit(
    async (values) => {
      try {
        const { order, accessKey } = await placeOrder.mutateAsync(values);
        rememberOrderKey(order.id, accessKey);
        cart.clear();
        if (values.paymentMethod === "online") router.push(`/pay/${order.id}`);
        else {
          toast("Order placed");
          router.push(`/order/${order.id}?placed=1`);
        }
      } catch (err) {
        form.setError("root", {
          message: applyServerErrors(form.setError, err, "Could not place order."),
        });
      }
    },
    (errs) => {
      const first = (["customer", "address"] as const).flatMap((g) =>
        Object.keys(errs[g] ?? {}),
      )[0];
      if (first) document.getElementById(`co-${first}`)?.focus();
    },
  );

  if (!cart.count) {
    return (
      <div className="container empty" style={{ minHeight: "50vh" }}>
        <h2>NOTHING TO CHECK OUT</h2>
        <p className="muted">Your cart is empty.</p>
        <Link href="/shop" className="btn btn--gold">
          Shop now
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div className="container">
          <nav className="crumbs">
            <Link href="/cart">Cart</Link>/<span>Checkout</span>
          </nav>
          <h1>CHECKOUT</h1>
        </div>
      </div>
      <form className="container cart-layout" onSubmit={submit} noValidate>
        <div style={{ display: "grid", gap: 24 }}>
          {!user && (
            <p className="muted" style={{ margin: 0 }}>
              Have an account?{" "}
              <Link className="gold" href="/account?next=/checkout">
                Log in
              </Link>{" "}
              for faster checkout — or continue as a guest.
            </p>
          )}

          <section className="panel">
            <h2>1. CONTACT</h2>
            <div style={{ display: "grid", gap: 16 }}>
              <Field id="co-name" label="Full name" error={errorFor("customer.name")?.message}>
                {input("customer.name", { autoComplete: "name" })}
              </Field>
              <div className="grid-2">
                <Field id="co-email" label="Email" error={errorFor("customer.email")?.message}>
                  {input("customer.email", { type: "email", autoComplete: "email" })}
                </Field>
                <Field
                  id="co-phone"
                  label="Mobile number"
                  error={errorFor("customer.phone")?.message}
                >
                  {input(
                    "customer.phone",
                    {
                      inputMode: "numeric",
                      autoComplete: "tel-national",
                      placeholder: "10-digit mobile",
                    },
                    10,
                  )}
                </Field>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>2. DELIVERY ADDRESS</h2>
            {(user?.addresses?.length ?? 0) > 1 && (
              <div className="addr-opts">
                {user!.addresses.map((a, i) => (
                  <button
                    type="button"
                    key={i}
                    className="pay-opt"
                    style={{ textAlign: "left" }}
                    onClick={() =>
                      form.setValue("address", a, { shouldValidate: form.formState.isSubmitted })
                    }
                  >
                    <Icon name="pin" size={18} />
                    <span>
                      {a.line1}, {a.city}, {a.state} {a.pincode}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: "grid", gap: 16 }}>
              <Field
                id="co-line1"
                label="House no., building, street"
                error={errorFor("address.line1")?.message}
              >
                {input("address.line1", { autoComplete: "address-line1" })}
              </Field>
              <Field id="co-line2" label="Area, landmark (optional)">
                {input("address.line2", { autoComplete: "address-line2" })}
              </Field>
              <div className="grid-3">
                <Field id="co-city" label="City" error={errorFor("address.city")?.message}>
                  {input("address.city", { autoComplete: "address-level2" })}
                </Field>
                <Field id="co-state" label="State" error={errorFor("address.state")?.message}>
                  <select
                    id="co-state"
                    className="select"
                    aria-invalid={!!errorFor("address.state")}
                    {...form.register("address.state")}
                  >
                    <option value="">Select state</option>
                    {STATES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  id="co-pincode"
                  label="PIN code"
                  error={errorFor("address.pincode")?.message}
                >
                  {input(
                    "address.pincode",
                    { inputMode: "numeric", autoComplete: "postal-code" },
                    6,
                  )}
                </Field>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>3. PAYMENT</h2>
            <div className="pay-opts" role="radiogroup">
              <label className={`pay-opt ${pay === "online" ? "is-active" : ""}`}>
                <input type="radio" value="online" {...form.register("paymentMethod")} />
                <div>
                  <b>Pay online — UPI, cards, net banking</b>
                  <span>Secure payment gateway. Your order is confirmed instantly.</span>
                </div>
              </label>
            </div>
            {errors.paymentMethod && <p className="field-error">{errors.paymentMethod.message}</p>}
          </section>
        </div>

        <aside className="panel summary">
          <h2>YOUR ORDER</h2>
          <div style={{ display: "grid", gap: 16 }}>
            <div>
              {quote.lines.map((l) => (
                <div
                  key={l.variantId}
                  style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0" }}
                >
                  <div
                    className="line__img"
                    style={{ width: 52, height: 60, position: "relative" }}
                  >
                    <img {...productImg(l.image, "96px")} alt="" decoding="async" />
                    <span className="badge-dot" style={{ top: -6, right: -6 }}>
                      {l.qty}
                    </span>
                  </div>
                  <div style={{ flex: 1, fontSize: 13 }}>
                    <b>{l.name}</b>
                    <div className="muted">{l.variant}</div>
                  </div>
                  <b>{inr(l.lineTotal)}</b>
                </div>
              ))}
            </div>
            {quote.errors.map((er) => (
              <p key={er.variantId} className="form-error">
                {er.error}
              </p>
            ))}
            <CouponBox />
            <div>
              <Totals quote={quote} />
            </div>
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <button
              className="btn btn--gold btn--block"
              disabled={busy || cart.pricing || quote.errors.length > 0}
            >
              {busy ? (
                <span className="spinner" />
              ) : pay === "online" ? (
                `Pay ${inr(quote.total)}`
              ) : (
                `Place order · ${inr(quote.total)}`
              )}
            </button>
            <small className="muted">
              By placing your order you agree to our{" "}
              <Link className="gold" href="/info/terms">
                terms
              </Link>{" "}
              and{" "}
              <Link className="gold" href="/info/returns">
                returns policy
              </Link>
              .
            </small>
          </div>
        </aside>
      </form>
    </>
  );
}

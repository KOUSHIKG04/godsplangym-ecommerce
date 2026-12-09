'use client';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent, InputHTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '../../../shared/ui/Icon.tsx';
import { CouponBox, Totals, useCart } from '../../cart/index.ts';
import { useAuth } from '../../account/index.ts';
import { useToast } from '../../../shared/ui/Toast.tsx';
import { api, rememberOrderKey } from '../../../shared/api/client.ts';
import { inr } from '../../../shared/lib/format.ts';
import { EMAIL_RE, PHONE_RE, PIN_RE, STATES } from '../../../shared/lib/validation.ts';
import type { Order, PaymentMethod } from '../../../shared/types.ts';
import { productImg } from '../../../shared/lib/images.ts';

interface CheckoutForm {
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

type FormErrors = Partial<Record<keyof CheckoutForm | 'paymentMethod', string>>;

const blank: CheckoutForm = { name: '', email: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };

function validate(f: CheckoutForm, paymentMethod: PaymentMethod | ''): FormErrors {
  const e: FormErrors = {};
  if (f.name.trim().length < 2) e.name = 'Enter your full name.';
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Enter a valid email.';
  if (!PHONE_RE.test(f.phone)) e.phone = 'Enter a 10-digit mobile number.';
  if (f.line1.trim().length < 5) e.line1 = 'Enter your house / street address.';
  if (f.city.trim().length < 2) e.city = 'Enter your city.';
  if (!f.state) e.state = 'Select your state.';
  if (!PIN_RE.test(f.pincode)) e.pincode = 'Enter a valid 6-digit PIN code.';
  if (!paymentMethod) e.paymentMethod = 'Choose a payment method.';
  return e;
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="field-error" id={`${id}-err`}>{error}</span>}
    </div>
  );
}

export default function Checkout() {
  const cart = useCart();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState<CheckoutForm>(blank);
  const [pay, setPay] = useState<PaymentMethod>('online');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const { quote } = cart;

  useEffect(() => { document.title = 'Checkout — Gods Plan Supplement'; }, []);
  useEffect(() => {
    if (!user) return;
    const a = user.addresses?.[0] || {};
    setF((x) => ({ ...x, name: x.name || user.name, email: x.email || user.email, phone: x.phone || user.phone || '', ...(x.line1 ? {} : a) }));
  }, [user]);

  const upd = (k: keyof CheckoutForm) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    let v = e.target.value;
    if (k === 'phone') v = v.replace(/\D/g, '').slice(0, 10);
    if (k === 'pincode') v = v.replace(/\D/g, '').slice(0, 6);
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const input = (k: keyof CheckoutForm, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={`co-${k}`} className="input" value={f[k]} onChange={upd(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `co-${k}-err` : undefined} {...props} />
  );

  if (!cart.count) {
    return (
      <div className="container empty" style={{ minHeight: '50vh' }}>
        <h2>NOTHING TO CHECK OUT</h2>
        <p className="muted">Your cart is empty.</p>
        <Link href="/shop" className="btn btn--gold">Shop now</Link>
      </div>
    );
  }


  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const errs = validate(f, pay);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please fix the highlighted fields.');
      document.getElementById(`co-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const { order, accessKey } = await api<{ order: Order; accessKey: string }>('/orders', {
        method: 'POST',
        body: {
          items: cart.items,
          coupon: cart.coupon || undefined,
          customer: { name: f.name, email: f.email, phone: f.phone },
          address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, pincode: f.pincode },
          paymentMethod: pay,
        },
      });
      rememberOrderKey(order.id, accessKey);
      cart.clear();
      if (pay === 'online') router.push(`/pay/${order.id}`);
      else { toast('Order placed'); router.push(`/order/${order.id}?placed=1`); }
    } catch (err) {
      const e = err as Error & { data?: { fieldErrors?: FormErrors } };
      setFormError(e.message || 'Could not place order.');
      if (e.data?.fieldErrors) setErrors(e.data.fieldErrors);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head"><div className="container"><nav className="crumbs"><Link href="/cart">Cart</Link>/<span>Checkout</span></nav><h1>CHECKOUT</h1></div></div>
      <form className="container cart-layout" onSubmit={submit} noValidate>
        <div style={{ display: 'grid', gap: 24 }}>
          {!user && <p className="muted" style={{ margin: 0 }}>Have an account? <Link className="gold" href="/account?next=/checkout">Log in</Link> for faster checkout — or continue as a guest.</p>}

          <section className="panel">
            <h2>1. CONTACT</h2>
            <div style={{ display: 'grid', gap: 16 }}>
              <Field id="co-name" label="Full name" error={errors.name}>{input('name', { autoComplete: 'name' })}</Field>
              <div className="grid-2">
                <Field id="co-email" label="Email" error={errors.email}>{input('email', { type: 'email', autoComplete: 'email' })}</Field>
                <Field id="co-phone" label="Mobile number" error={errors.phone}>{input('phone', { inputMode: 'numeric', autoComplete: 'tel-national', placeholder: '10-digit mobile' })}</Field>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>2. DELIVERY ADDRESS</h2>
            {(user?.addresses?.length ?? 0) > 1 && (
              <div className="addr-opts">
                {user!.addresses.map((a, i) => (
                  <button type="button" key={i} className="pay-opt" style={{ textAlign: 'left' }} onClick={() => setF((x) => ({ ...x, ...a }))}>
                    <Icon name="pin" size={18} /><span>{a.line1}, {a.city}, {a.state} {a.pincode}</span>
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: 'grid', gap: 16 }}>
              <Field id="co-line1" label="House no., building, street" error={errors.line1}>{input('line1', { autoComplete: 'address-line1' })}</Field>
              <Field id="co-line2" label="Area, landmark (optional)">{input('line2', { autoComplete: 'address-line2' })}</Field>
              <div className="grid-3">
                <Field id="co-city" label="City" error={errors.city}>{input('city', { autoComplete: 'address-level2' })}</Field>
                <Field id="co-state" label="State" error={errors.state}>
                  <select id="co-state" className="select" value={f.state} onChange={upd('state')} aria-invalid={!!errors.state}>
                    <option value="">Select state</option>
                    {STATES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field id="co-pincode" label="PIN code" error={errors.pincode}>{input('pincode', { inputMode: 'numeric', autoComplete: 'postal-code' })}</Field>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>3. PAYMENT</h2>
            <div className="pay-opts" role="radiogroup">
              <label className={`pay-opt ${pay === 'online' ? 'is-active' : ''}`}>
                <input type="radio" name="pay" value="online" checked={pay === 'online'} onChange={() => setPay('online')} />
                <div><b>Pay online — UPI, cards, net banking</b><span>Secure payment gateway. Your order is confirmed instantly.</span></div>
              </label>
            </div>
            {errors.paymentMethod && <p className="field-error">{errors.paymentMethod}</p>}
          </section>
        </div>

        <aside className="panel summary">
          <h2>YOUR ORDER</h2>
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              {quote.lines.map((l) => (
                <div key={l.variantId} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0' }}>
                  <div className="line__img" style={{ width: 52, height: 60, position: 'relative' }}><img {...productImg(l.image, '96px')} alt="" decoding="async" /><span className="badge-dot" style={{ top: -6, right: -6 }}>{l.qty}</span></div>
                  <div style={{ flex: 1, fontSize: 13 }}><b>{l.name}</b><div className="muted">{l.variant}</div></div>
                  <b>{inr(l.lineTotal)}</b>
                </div>
              ))}
            </div>
            {quote.errors.map((er) => <p key={er.variantId} className="form-error">{er.error}</p>)}
            <CouponBox />
            <div><Totals quote={quote} /></div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <button className="btn btn--gold btn--block" disabled={busy || cart.pricing || quote.errors.length > 0}>
              {busy ? <span className="spinner" /> : pay === 'online' ? `Pay ${inr(quote.total)}` : `Place order · ${inr(quote.total)}`}
            </button>
            <small className="muted">By placing your order you agree to our <Link className="gold" href="/info/terms">terms</Link> and <Link className="gold" href="/info/returns">returns policy</Link>.</small>
          </div>
        </aside>
      </form>
    </>
  );
}

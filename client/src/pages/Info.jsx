import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import NotFound from './NotFound.jsx';
import { api } from '../lib.js';

function ContactForm() {
  const [f, setF] = useState({ name: '', email: '', message: '' });
  const [state, setState] = useState({ busy: false, ok: false, error: '' });
  if (state.ok) return <p className="form-ok">Thanks, {f.name.split(' ')[0]}! We’ll reply to {f.email} within one working day.</p>;
  return (
    <form
      className="panel"
      style={{ display: 'grid', gap: 14, marginTop: 24 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true, ok: false, error: '' });
        try { await api('/contact', { method: 'POST', body: f }); setState({ busy: false, ok: true, error: '' }); }
        catch (err) { setState({ busy: false, ok: false, error: err.message }); }
      }}
    >
      <div className="grid-2">
        <div className="field"><label htmlFor="c-name">Name</label><input id="c-name" className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="c-email">Email</label><input id="c-email" type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      </div>
      <div className="field"><label htmlFor="c-msg">Message</label><textarea id="c-msg" className="textarea" rows={5} required minLength={10} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      {state.error && <p className="form-error">{state.error}</p>}
      <button className="btn btn--gold" disabled={state.busy} style={{ justifySelf: 'start' }}>{state.busy ? 'Sending…' : 'Send message'}</button>
    </form>
  );
}

const PAGES = {
  about: {
    title: 'ABOUT GODS PLAN',
    body: (
      <>
        <p>Gods Plan Supplement is an Indian sports-nutrition reseller built on one promise: every tub is the real thing. We buy directly from brands and their authorised importers — never from grey-market traders — and store stock in climate-controlled warehouses.</p>
        <h2>What we stand for</h2>
        <ul>
          <li>100% authentic, brand-sealed products with verifiable batch codes</li>
          <li>Honest pricing, with MRP and discounts shown up front</li>
          <li>Fast dispatch within 24 hours, pan-India</li>
          <li>Real people on support, Monday to Saturday</li>
        </ul>
      </>
    ),
  },
  shipping: {
    title: 'SHIPPING POLICY',
    body: (
      <>
        <p>Orders are packed and dispatched within 24 hours (Monday–Saturday). Delivery usually takes 2–5 working days depending on your PIN code.</p>
        <h2>Charges</h2>
        <p>Shipping is <b>free on orders of ₹999 or more</b> (after discounts). Below that, a flat ₹79 applies. Cash on delivery is available on orders up to ₹10,000.</p>
        <h2>Tracking</h2>
        <p>Use <Link className="gold" to="/track">Track order</Link> with your order number and mobile number at any time.</p>
      </>
    ),
  },
  returns: {
    title: 'RETURNS & REFUNDS',
    body: (
      <>
        <p>If your product arrives damaged, tampered with, expired or incorrect, tell us within <b>7 days</b> of delivery and we’ll replace it or refund you in full.</p>
        <h2>Conditions</h2>
        <ul><li>The seal must be unbroken (unless the product was damaged or incorrect).</li><li>Keep the original packaging and invoice.</li></ul>
        <h2>Cancellations</h2>
        <p>You can cancel an order from its order page until it is packed. Prepaid orders are refunded to the original payment method within 5–7 working days.</p>
      </>
    ),
  },
  authenticity: {
    title: 'VERIFY AUTHENTICITY',
    body: (
      <>
        <p>Every product we sell comes directly from the brand or its authorised importer. Each pack carries the brand’s seal and a batch / lot code.</p>
        <h2>How to verify</h2>
        <ol>
          <li>Find the batch code or scratch code on the pack.</li>
          <li>Enter it on the brand’s official verification page (GNC, C9 Nutrition and Outlast Labz all offer one).</li>
          <li>If anything doesn’t match, <Link className="gold" to="/info/contact">contact us</Link> — we’ll refund you in full.</li>
        </ol>
      </>
    ),
  },
  faq: {
    title: 'FAQS',
    body: (
      <>
        {[
          ['Are your products original?', 'Yes. We source only from brands and authorised importers, and every pack has a verifiable batch code.'],
          ['Do you offer cash on delivery?', 'Yes, on orders up to ₹10,000.'],
          ['How long does delivery take?', 'Usually 2–5 working days after dispatch. We dispatch within 24 hours.'],
          ['Which coupon codes can I use?', 'GODSPLAN10 gives 10% off (up to ₹500). FIRSTGAIN gives ₹200 off orders above ₹1,999. One coupon per order.'],
          ['Can I cancel my order?', 'Yes — from your order page, until the order is packed.'],
          ['Do I need an account?', 'No, you can check out as a guest. An account lets you see order history and save addresses and your wishlist.'],
        ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </>
    ),
  },
  contact: {
    title: 'CONTACT US',
    body: (
      <>
        <p>Email <a className="gold" href="mailto:support@godsplan.in">support@godsplan.in</a> or call <a className="gold" href="tel:+919876543210">+91 98765 43210</a> (Mon–Sat, 10am–7pm). Or send us a message:</p>
        <ContactForm />
      </>
    ),
  },
  terms: {
    title: 'TERMS OF SERVICE',
    body: (
      <>
        <p>By using this website and placing an order you agree to these terms. Prices are in Indian Rupees and include GST. We may cancel an order if an item becomes unavailable or a pricing error occurs; any payment is refunded in full.</p>
        <p>Supplements are not a substitute for a balanced diet. Consult a doctor before use if you are pregnant, nursing, under 18 or have a medical condition.</p>
      </>
    ),
  },
  privacy: {
    title: 'PRIVACY POLICY',
    body: (
      <>
        <p>We collect only what we need to deliver your order: your name, contact details and address. We never sell your data. Payment details are handled by the payment gateway and are never stored on our servers.</p>
        <p>If you subscribe to our newsletter you can unsubscribe at any time from any email.</p>
      </>
    ),
  },
};

export default function Info() {
  const { page } = useParams();
  const content = PAGES[page];
  useEffect(() => { if (content) document.title = `${content.title} — Gods Plan Supplement`; }, [content]);
  if (!content) return <NotFound />;
  return (
    <>
      <div className="page-head"><div className="container"><span className="eyebrow">Gods Plan Supplement</span><h1>{content.title}</h1></div></div>
      <div className="container prose" style={{ padding: '40px var(--gutter) 96px' }}>{content.body}</div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { CartLines, ShipMeter } from '../components/CartDrawer.jsx';
import { useCart } from '../state.jsx';
import { inr } from '../lib.js';

export function CouponBox() {
  const cart = useCart();
  const [code, setCode] = useState('');
  const { quote } = cart;
  const apply = () => { if (code.trim()) cart.applyCoupon(code.trim().toUpperCase()); };
  if (quote.coupon) {
    return (
      <div className="applied">
        <span><Icon name="tag" size={14} /> <b>{quote.coupon.code}</b> — {quote.coupon.description}</span>
        <button type="button" className="remove-btn" onClick={() => cart.applyCoupon('')}>Remove</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className="coupon">
        <label className="sr-only" htmlFor="coupon">Coupon code</label>
        <input id="coupon" className="input" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
        <button type="button" className="btn btn--outline-gold btn--sm" onClick={apply}>Apply</button>
      </div>
      {cart.coupon && quote.couponError && <small style={{ color: '#ff8a8d' }}>{quote.couponError}</small>}
      <small className="muted">Try <b className="gold">GODSPLAN10</b> for 10% off, or <b className="gold">FIRSTGAIN</b> for ₹200 off above ₹1,999.</small>
    </div>
  );
}

export function Totals({ quote }) {
  return (
    <>
      <div className="sum-row"><span>Subtotal</span><b>{inr(quote.subtotal)}</b></div>
      {quote.savings > 0 && <div className="sum-row"><span>You save on MRP</span><b className="save">{inr(quote.savings)}</b></div>}
      {quote.discount > 0 && <div className="sum-row"><span>Coupon ({quote.coupon?.code})</span><b className="save">−{inr(quote.discount)}</b></div>}
      <div className="sum-row"><span>Shipping</span><b>{quote.shipping ? inr(quote.shipping) : 'FREE'}</b></div>
      <div className="sum-row total"><span>Total</span><b>{inr(quote.total)}</b></div>
      <small className="muted">Prices include GST.</small>
    </>
  );
}

export default function Cart() {
  const cart = useCart();
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Your cart — Gods Plan Supplement'; }, []);

  if (!cart.count) {
    return (
      <div className="container empty" style={{ minHeight: '50vh' }}>
        <Icon name="bag" size={56} />
        <h2>YOUR CART IS EMPTY</h2>
        <p className="muted">Looks like you haven’t added anything yet.</p>
        <Link to="/shop" className="btn btn--gold">Start shopping</Link>
      </div>
    );
  }
  return (
    <>
      <div className="page-head"><div className="container"><h1>YOUR CART</h1></div></div>
      <div className="container cart-layout">
        <div>
          <ShipMeter quote={cart.quote} />
          {cart.quote.errors.map((e) => <p key={e.variantId} className="form-error" style={{ marginTop: 12 }}>{e.error}</p>)}
          <CartLines />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20, gap: 12, flexWrap: 'wrap' }}>
            <Link to="/shop" className="link-gold">← Continue shopping</Link>
            <button className="remove-btn" onClick={cart.clear}>Empty cart</button>
          </div>
        </div>
        <aside className="panel summary">
          <h2>ORDER SUMMARY</h2>
          <div style={{ display: 'grid', gap: 16 }}>
            <CouponBox />
            <div><Totals quote={cart.quote} /></div>
            <button className="btn btn--gold btn--block" disabled={cart.pricing || !cart.quote.lines.length} onClick={() => navigate('/checkout')}>Proceed to checkout</button>
            <div className="mini-trust" style={{ gridTemplateColumns: '1fr', padding: '12px 0' }}>
              <div><Icon name="shield" size={18} />Secure checkout · 100% authentic</div>
              <div><Icon name="truck" size={18} />Cash on delivery available</div>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

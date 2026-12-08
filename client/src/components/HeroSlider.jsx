import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Socials } from './Footer.jsx';
import { useCart } from '../state.jsx';
import { api, inr } from '../lib.js';

const AUTOPLAY_MS = 5000;
const pickVariant = (p) => [...p.variants].sort((a, b) => b.price - a.price).find((v) => v.stock > 0) || p.variants[0];

function JoinForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, msg: '', error: '' });
  return (
    <form
      style={{ display: 'grid', gap: 10 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true, msg: '', error: '' });
        try {
          const r = await api('/newsletter', { method: 'POST', body: { email } });
          setState({ busy: false, msg: r.message, error: '' });
          setEmail('');
        } catch (err) {
          setState({ busy: false, msg: '', error: err.message });
        }
      }}
    >
      <input className="input" type="email" required placeholder="Your email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn btn--gold btn--block" disabled={state.busy}>{state.busy ? 'Joining…' : 'Subscribe'}</button>
      {state.msg && <small style={{ color: 'var(--gold-300)', fontWeight: 600 }}>{state.msg}</small>}
      {state.error && <small style={{ color: '#ffb3b5' }}>{state.error}</small>}
    </form>
  );
}

export default function HeroSlider({ products }) {
  const cart = useCart();
  const slides = products.slice(0, 3);
  const n = slides.length;
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState(0);
  const [animating, setAnimating] = useState(true);
  const [paused, setPaused] = useState(false);
  const root = useRef(null);
  const start = useRef(null);

  const go = useCallback((i) => { setAnimating(true); setIndex(((i % n) + n) % n); }, [n]);
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  // autoplay (pauses on hover, focus, drag, hidden tab and reduced motion)
  useEffect(() => {
    if (paused || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => { if (!document.hidden) next(); }, AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, paused, next, n]);

  // swipe / drag
  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('a,button,input,form')) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    setAnimating(false);
    setPaused(true);
  };
  const onPointerMove = (e) => {
    const s = start.current;
    if (!s) {
      // mouse parallax on the active product
      const r = root.current.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      root.current.style.setProperty('--tilt-y', `${x * 14}deg`);
      root.current.style.setProperty('--tilt-x', `${-y * 10}deg`);
      return;
    }
    const dx = e.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
      s.moved = true;
      root.current.setPointerCapture?.(s.id);
    }
    if (s.moved) setDrag(dx);
  };
  const endDrag = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const width = root.current.offsetWidth;
    const threshold = Math.min(120, width * 0.15);
    if (drag < -threshold) next();
    else if (drag > threshold) prev();
    else setAnimating(true);
    setDrag(0);
    setPaused(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  };

  if (!n) return <section className="hero skeleton" aria-busy="true" />;

  return (
    <section
      ref={root}
      className="hero"
      aria-roledescription="carousel"
      aria-label="Featured products"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => { setPaused(false); root.current?.style.setProperty('--tilt-y', '0deg'); root.current?.style.setProperty('--tilt-x', '0deg'); }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{ cursor: start.current ? 'grabbing' : 'grab' }}
    >
      <div className={`hero__track ${animating ? 'is-animating' : ''}`} style={{ transform: `translateX(calc(${-index * 100}% + ${drag}px))` }}>
        {slides.map((p, i) => {
          const v = pickVariant(p);
          return (
            <div
              key={p.id}
              className={`slide ${i === index ? 'is-active' : ''}`}
              style={{ '--slide-bg': p.heroColor || '#1c1c1c' }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${p.name}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              <div className="slide__inner">
                <h2 className="slide__headline" aria-label={p.name}>
                  {(p.headline || [p.name]).map((w) => <span key={w}>{w}</span>)}
                </h2>
                <div className="slide__stage">
                  <div className="slide__floor" />
                  <img className="slide__product" src={p.image} alt={`${p.name} ${v.label}`} draggable="false" fetchpriority={i === 0 ? 'high' : 'auto'} />
                  {p.badge && <span className="slide__tag">{p.badge}</span>}
                </div>
                <div className="slide__info">
                  <span className="slide__eyebrow">{p.brand} · {p.flavor} · {v.label}</span>
                  {p.highlights?.length > 0 && (
                    <div className="stats">
                      {p.highlights.map(([val, label], k) => (
                        <div key={label} style={{ display: 'contents' }}>
                          {k > 0 && <span className="divider" />}
                          <div className="stat"><b>{val}</b><span>{label}</span></div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="slide__cta">
                    <div className="price-block"><b>{inr(v.price)}</b>{v.mrp > v.price && <small>MRP {inr(v.mrp)}</small>}</div>
                    <Link className="btn btn--gold" to={`/product/${p.slug}?v=${v.id}`}>Shop now</Link>
                    <button className="btn btn--outline" onClick={() => cart.add(p, v)} disabled={v.stock <= 0}>Add to cart</button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hero__frame" aria-hidden="true" />
      <span className="hero__side" aria-hidden="true">GODS PLAN SUPPLEMENT — EST. 2024 — 100% AUTHENTIC</span>

      <aside className="hero__aside">
        <h3>FOLLOW THE PLAN</h3>
        <p>Tag @godsplansupplement on your gains to get featured.</p>
        <Socials />
        <div style={{ height: 20 }} />
        <h3>JOIN THE PLAN</h3>
        <p>Get 10% off your first order + early access to new drops.</p>
        <JoinForm />
      </aside>

      <div className="hero__dots" role="tablist" aria-label="Choose slide">
        {slides.map((p, i) => (
          <button key={p.id} role="tab" aria-selected={i === index} aria-label={`Show ${p.name}`} className={`hero__dot ${i === index ? 'is-active' : ''}`} onClick={() => go(i)} />
        ))}
      </div>

      <div className="hero__controls">
        <button className="round-btn" onClick={prev} aria-label="Previous slide"><Icon name="arrow-left" size={20} /></button>
        <div className="counter" aria-live="polite">
          <b>{String(index + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</b>
          <div className="progress"><i style={{ left: `${(index * 100) / n}%`, width: `${100 / n}%` }} /></div>
        </div>
        <button className="round-btn round-btn--gold" onClick={next} aria-label="Next slide"><Icon name="arrow-right" size={20} /></button>
        <span className="swipe-hint" aria-hidden="true"><Icon name="hand" size={18} />SWIPE</span>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useCatalog } from '../state.jsx';
import { inr } from '../lib.js';

export default function SearchOverlay({ onClose }) {
  const { products } = useCatalog();
  const [q, setQ] = useState('');
  const input = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    input.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return products.slice(0, 6);
    return products.filter((p) => [p.name, p.brand, p.category, p.flavor].join(' ').toLowerCase().includes(needle));
  }, [q, products]);

  return (
    <div className="search" role="dialog" aria-modal="true" aria-label="Search">
      <div className="container">
        <form className="search__bar" onSubmit={(e) => { e.preventDefault(); navigate(`/shop?q=${encodeURIComponent(q.trim())}`); }}>
          <Icon name="search" size={32} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="SEARCH WHEY, GAINERS, BRANDS…" aria-label="Search products" />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search"><Icon name="x" size={28} /></button>
        </form>
        <p className="muted" style={{ fontSize: 12, letterSpacing: '0.14em', marginTop: 18 }}>
          {q ? `${results.length} RESULT${results.length === 1 ? '' : 'S'}` : 'POPULAR RIGHT NOW'}
        </p>
        <div className="search__results">
          {results.map((p) => (
            <Link key={p.id} to={`/product/${p.slug}`} className="search__item" onClick={onClose}>
              <img src={p.thumb || p.image} alt="" />
              <div>
                <div className="card__brand">{p.brand}</div>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                <div className="muted" style={{ fontSize: 13 }}>From {inr(p.minPrice)} · {p.variants.map((v) => v.label).join(' / ')}</div>
              </div>
            </Link>
          ))}
          {q && !results.length && <p className="muted">No products match “{q}”. Try “whey” or “gainer”.</p>}
        </div>
      </div>
    </div>
  );
}

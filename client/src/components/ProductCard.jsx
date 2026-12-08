import { Link } from 'react-router-dom';
import Icon, { Stars } from './Icon.jsx';
import { useCart, useWishlist } from '../state.jsx';
import { inr, pctOff } from '../lib.js';

/** Card for one product size (matches the Figma "Product Card" component). */
export default function ProductCard({ product, variant, badge }) {
  const cart = useCart();
  const wish = useWishlist();
  const v = variant || product.variants[0];
  const off = pctOff(v.price, v.mrp);
  const href = `/product/${product.slug}?v=${v.id}`;
  const label = badge ?? (off ? `-${off}%` : product.tags?.includes('new') ? 'NEW' : null);
  const out = v.stock <= 0;
  const title = product.variants.length > 1 ? `${product.name} – ${v.label}` : product.name;

  return (
    <article className="card">
      <div className="card__media">
        <Link to={href} aria-label={title} style={{ display: 'contents' }}>
          <img src={product.thumb || product.image} alt={title} loading="lazy" />
        </Link>
        {label && <span className="card__badge">{out ? 'SOLD OUT' : label}</span>}
        <button
          className={`icon-btn card__wish ${wish.has(product.id) ? 'is-on' : ''}`}
          onClick={() => wish.toggle(product.id, product.name)}
          aria-label={wish.has(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={wish.has(product.id)}
        >
          <Icon name="heart" size={20} />
        </button>
      </div>
      <div className="card__body">
        <span className="card__brand">{product.brand}</span>
        <h3 className="card__name"><Link to={href}>{title}</Link></h3>
        <Stars value={product.rating} count={product.reviewCount} />
        <div className="price-row">
          <b>{inr(v.price)}</b>
          {v.mrp > v.price && <s>{inr(v.mrp)}</s>}
        </div>
        <button className="btn btn--gold btn--block" disabled={out} onClick={() => cart.add(product, v)}>
          {out ? 'Out of stock' : 'Add to cart'}
        </button>
      </div>
    </article>
  );
}

export function SectionHead({ eyebrow, title, children }) {
  return (
    <div className="section-head">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}

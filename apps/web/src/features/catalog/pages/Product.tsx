'use client';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import Icon, { Stars } from '../../../shared/ui/Icon.tsx';
import ProductCard, { SectionHead } from '../components/ProductCard.tsx';
import { Qty, useCart } from '../../cart/index.ts';
import { useAuth } from '../../account/index.ts';
import { useToast } from '../../../shared/ui/Toast.tsx';
import { useWishlist } from '../WishlistContext.tsx';
import { api } from '../../../shared/api/client.ts';
import { inr, pctOff } from '../../../shared/lib/format.ts';
import type { Product as ProductModel, Review } from '../../../shared/types.ts';
import { productImg } from '../../../shared/lib/images.ts';

interface ProductDetailData {
  product: ProductModel;
  reviews: Review[];
  related: ProductModel[];
}

function ReviewForm({ productId, onAdded }: { productId: string; onAdded: (r: Review) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return <p className="muted">Want to leave a review? <Link className="gold" href="/account">Log in</Link> first.</p>;
  return (
    <form
      className="panel"
      style={{ display: 'grid', gap: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        try {
          const r = await api<Review>(`/products/${productId}/reviews`, { method: 'POST', body: { rating, text, city } });
          onAdded(r); setText(''); toast('Thanks! Your review is live.');
        } catch (err) { setError(err instanceof Error ? err.message : 'Could not post review.'); }
        setBusy(false);
      }}
    >
      <h3>WRITE A REVIEW</h3>
      <div className="star-input" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((i) => (
          <button type="button" key={i} role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} className={i <= rating ? 'on' : ''} onClick={() => setRating(i)}><Icon name="star" size={26} stroke={1.5} /></button>
        ))}
      </div>
      <div className="field"><label htmlFor="rv-text">Your review</label><textarea id="rv-text" className="textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="How did it taste, mix and work for you?" /></div>
      <div className="field"><label htmlFor="rv-city">City (optional)</label><input id="rv-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} /></div>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn--gold" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? 'Posting…' : 'Post review'}</button>
    </form>
  );
}

export default function Product() {
  const { slug } = useParams<{ slug: string }>();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const cart = useCart();
  const wish = useWishlist();
  const [data, setData] = useState<ProductDetailData | null>(null);
  const [error, setError] = useState('');
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState('description');
  const media = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setData(null); setError('');
    api<ProductDetailData>(`/products/${slug}`).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Product not found.'));
  }, [slug]);

  const product = data?.product;
  const variant = product && (product.variants.find((v) => v.id === params.get('v')) || product.variants.find((v) => v.stock > 0) || product.variants[0]);
  useEffect(() => { if (product) document.title = `${product.name} — Gods Plan Supplement`; }, [product]);
  useEffect(() => { setQty(1); }, [variant?.id]);

  if (error) return <div className="container empty"><h2>PRODUCT NOT FOUND</h2><p className="muted">{error}</p><Link className="btn btn--gold" href="/shop">Back to shop</Link></div>;
  if (!product || !variant || !data) return <div className="container pdp"><div className="skeleton" style={{ aspectRatio: 1 }} /><div className="skeleton" style={{ height: 480 }} /></div>;

  const off = pctOff(variant.price, variant.mrp);
  const maxQty = Math.min(10, variant.stock);
  const stockNote = variant.stock <= 0 ? ['out', 'Out of stock — check back soon'] : variant.stock <= 10 ? ['low', `Hurry — only ${variant.stock} left`] : ['ok', 'In stock, ships in 24 hours'];

  const tilt = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = media.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--tilt-y', `${((e.clientX - r.left) / r.width - 0.5) * 16}deg`);
    el.style.setProperty('--tilt-x', `${-((e.clientY - r.top) / r.height - 0.5) * 12}deg`);
  };

  return (
    <>
      <div className="container" style={{ paddingTop: 28 }}>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link>/<Link href="/shop">Shop</Link>/<Link href={`/shop?category=${product.category}`}>{product.category}</Link>/<span>{product.name}</span></nav>
      </div>
      <div className="container pdp">
        <div className="pdp__media" ref={media} onMouseMove={tilt} onMouseLeave={() => { media.current?.style.setProperty('--tilt-y', '0deg'); media.current?.style.setProperty('--tilt-x', '0deg'); }} style={{ '--pdp-bg': product.heroColor } as CSSProperties}>
          <img {...productImg(product.image, '(max-width: 960px) 60vw, 420px')} alt={`${product.name} ${variant.label}`} fetchPriority="high" />
          {product.badge && <span className="slide__tag">{product.badge}</span>}
        </div>

        <div className="pdp__info">
          <span className="card__brand">{product.brand}</span>
          <h1>{product.name}</h1>
          <a href="#reviews" onClick={() => setTab('reviews')} style={{ width: 'fit-content' }}><Stars value={product.rating} count={product.reviewCount} size={16} /></a>
          <div>
            <div className="pdp__price">
              <b>{inr(variant.price)}</b>
              {off > 0 && <><s>MRP {inr(variant.mrp)}</s><em>{off}% OFF</em></>}
            </div>
            <small className="muted">Inclusive of all taxes · Flat ₹79 delivery</small>
          </div>

          {product.flavor && <div><div className="opt-label">Flavour: <b>{product.flavor}</b></div></div>}
          <div>
            <div className="opt-label">Size: <b>{variant.label}</b></div>
            <div className="chips" role="radiogroup" aria-label="Size">
              {product.variants.map((v) => (
                <button key={v.id} role="radio" aria-checked={v.id === variant.id} className={`chip ${v.id === variant.id ? 'is-active' : ''}`} disabled={v.stock <= 0} onClick={() => router.replace(`${pathname}?v=${v.id}`, { scroll: false })}>
                  {v.label}<small>{inr(v.price)}</small>
                </button>
              ))}
            </div>
          </div>

          <p className={`stock-note ${stockNote[0]}`} style={{ margin: 0 }}>{stockNote[1]}</p>

          <div className="buy-row">
            <Qty value={qty} max={maxQty} onChange={(q) => setQty(Math.max(1, Math.min(maxQty, q)))} />
            <button className="btn btn--gold" disabled={variant.stock <= 0} onClick={() => cart.add(product, variant, qty)}>Add to cart</button>
            <button className="btn btn--outline" disabled={variant.stock <= 0} onClick={() => { cart.add(product, variant, qty, { silent: true }); router.push('/checkout'); }}>Buy now</button>
            <button className={`icon-btn card__wish ${wish.has(product.id) ? 'is-on' : ''}`} style={{ width: 52, height: 52, border: '1px solid rgba(255,255,255,.25)', borderRadius: 2 }} onClick={() => wish.toggle(product.id, product.name)} aria-label="Toggle wishlist" aria-pressed={wish.has(product.id)}><Icon name="heart" /></button>
          </div>

          {(product.highlights?.length ?? 0) > 0 && (
            <div className="stats">
              {product.highlights!.map(([v, l], i) => (
                <div key={l} style={{ display: 'contents' }}>{i > 0 && <span className="divider" />}<div className="stat"><b className="gold">{v}</b><span>{l}</span></div></div>
              ))}
            </div>
          )}

          <div className="mini-trust">
            <div><Icon name="shield" size={20} />100% authentic, brand-sealed</div>
            <div><Icon name="truck" size={20} />Ships in 24 hrs, pan-India</div>
            <div><Icon name="check" size={20} />Secure online payment</div>
          </div>
        </div>
      </div>

      <section className="container" style={{ paddingBottom: 72 }} id="reviews">
        <div className="pdp-tabs" role="tablist">
          {[['description', 'Description'], ['nutrition', 'Nutrition'], ['use', 'How to use'], ['reviews', `Reviews (${data.reviews.length})`]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <div className="prose" style={{ maxWidth: 860 }}>
          {tab === 'description' && <p>{product.description || 'No description yet.'}</p>}
          {tab === 'nutrition' && (product.nutrition?.length ? <table className="spec"><tbody>{product.nutrition.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table> : <p>See the label on the pack for full nutrition facts.</p>)}
          {tab === 'use' && <p>{product.howToUse || 'Follow the directions on the label.'}</p>}
          {tab === 'reviews' && (
            <div style={{ display: 'grid', gap: 20 }}>
              {data.reviews.map((r) => (
                <div key={r.id} className="review" style={{ padding: 24 }}>
                  <Stars value={r.rating} />
                  <q>{r.text}</q>
                  <div className="author"><div><b>{r.name}{r.city ? ` · ${r.city}` : ''}</b><span>{r.verified ? 'Verified buyer' : 'Customer'} · {new Date(r.createdAt).toLocaleDateString('en-IN')}</span></div></div>
                </div>
              ))}
              {!data.reviews.length && <p>No reviews yet — be the first.</p>}
              <ReviewForm productId={product.id} onAdded={(r) => setData((d) => (d ? { ...d, reviews: [r, ...d.reviews], product: { ...d.product, reviewCount: d.product.reviewCount + 1 } } : d))} />
            </div>
          )}
        </div>
      </section>

      {data.related.length > 0 && (
        <section className="container" style={{ paddingBottom: 96 }}>
          <SectionHead eyebrow="You may also like" title="COMPLETE THE STACK" />
          <div className="product-grid">{data.related.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} variant={p.variants.find((v) => v.stock > 0) || p.variants[0]} />)}</div>
        </section>
      )}
    </>
  );
}

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard.jsx';
import Icon from '../components/Icon.jsx';
import { useCatalog, useWishlist } from '../state.jsx';

export default function Wishlist() {
  const { products, loading } = useCatalog();
  const wish = useWishlist();
  useEffect(() => { document.title = 'Wishlist — Gods Plan Supplement'; }, []);
  const saved = products.filter((p) => wish.has(p.id));
  return (
    <>
      <div className="page-head"><div className="container"><span className="eyebrow">Saved for later</span><h1>WISHLIST</h1></div></div>
      <div className="container" style={{ paddingTop: 40, paddingBottom: 96 }}>
        {loading ? <div className="skeleton" style={{ height: 300 }} /> : saved.length ? (
          <div className="product-grid">{saved.map((p) => <ProductCard key={p.id} product={p} variant={p.variants.find((v) => v.stock > 0) || p.variants[0]} />)}</div>
        ) : (
          <div className="empty"><Icon name="heart" size={48} /><h2>NOTHING SAVED YET</h2><p className="muted">Tap the heart on any product to save it here.</p><Link to="/shop" className="btn btn--gold">Browse products</Link></div>
        )}
      </div>
    </>
  );
}

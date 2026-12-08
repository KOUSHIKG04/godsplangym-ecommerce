import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import Icon from './Icon.jsx';
import SearchOverlay from './SearchOverlay.jsx';
import { useAuth, useCart, useWishlist } from '../state.jsx';

export const NAV = [
  { label: 'Shop All', to: '/shop' },
  { label: 'Protein', to: '/shop?category=protein' },
  { label: 'Gainers', to: '/shop?category=gainers' },
  { label: 'Pre-Workout', to: '/shop?category=pre-workout' },
  { label: 'Vitamins', to: '/shop?category=vitamins' },
  { label: 'Offers', to: '/shop?sort=discount' },
];

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Gods Plan Supplement — home">
      <img src="/images/logo-icon.webp" alt="" width="62" height="44" />
      <span className="brand__name"><b>GODS PLAN</b><span>SUPPLEMENT</span></span>
    </Link>
  );
}

export default function Header({ overlay }) {
  const { count, setOpen } = useCart();
  const { user } = useAuth();
  const wish = useWishlist();
  const [stuck, setStuck] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const { pathname, search: qs } = useLocation();
  const [params] = useSearchParams();

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { setMenu(false); setSearch(false); }, [pathname, qs]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === '/' && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); setSearch(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isActive = (to) => {
    const [path, query] = to.split('?');
    if (path !== pathname) return false;
    if (!query) return !params.get('category') && !params.get('sort');
    const [k, v] = query.split('=');
    return params.get(k) === v;
  };

  return (
    <>
      <header className={`header ${overlay ? 'header--overlay' : ''} ${overlay && stuck ? 'is-stuck' : ''}`}>
        <div className="header__inner">
          <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <Brand />
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.label} to={n.to} className={() => (isActive(n.to) ? 'active' : '')}>{n.label.toUpperCase()}</NavLink>
            ))}
          </nav>
          <div className="header__actions">
            <button className="icon-btn" onClick={() => setSearch(true)} aria-label="Search products"><Icon name="search" /></button>
            <Link className="icon-btn" to="/wishlist" aria-label={`Wishlist, ${wish.ids.length} items`}>
              <Icon name="heart" />
              {wish.ids.length > 0 && <span className="badge-dot">{wish.ids.length}</span>}
            </Link>
            <Link className="icon-btn header__acct" to="/account" aria-label={user ? `Account: ${user.name}` : 'Log in'}><Icon name="user" /></Link>
            <button className="icon-btn" onClick={() => setOpen(true)} aria-label={`Cart, ${count} items`}>
              <Icon name="bag" />
              {count > 0 && <span className="badge-dot">{count}</span>}
            </button>
          </div>
        </div>
      </header>

      {menu && (
        <>
          <div className="drawer-backdrop" onClick={() => setMenu(false)} />
          <aside className="drawer drawer--left" aria-label="Menu">
            <div className="drawer__head">
              <Brand />
              <button className="icon-btn" onClick={() => setMenu(false)} aria-label="Close menu"><Icon name="x" /></button>
            </div>
            <div className="drawer__body mobile-nav">
              {NAV.map((n) => <Link key={n.label} to={n.to}>{n.label}</Link>)}
              <Link to="/track">Track order</Link>
              <Link to="/account">{user ? 'My account' : 'Log in / Sign up'}</Link>
              {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
            </div>
          </aside>
        </>
      )}
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
    </>
  );
}

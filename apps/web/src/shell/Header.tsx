"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "../shared/ui/Icon.tsx";
import SearchOverlay from "./SearchOverlay.tsx";
import { useAuth } from "../features/account/index.ts";
import { useCart } from "../features/cart/index.ts";
import { useWishlist } from "../features/catalog/index.ts";

export const NAV = [
  { label: "Shop All", to: "/shop" },
  { label: "Protein", to: "/shop?category=protein" },
  { label: "Gainers", to: "/shop?category=gainers" },
  { label: "Pre-Workout", to: "/shop?category=pre-workout" },
  { label: "Vitamins", to: "/shop?category=vitamins" },
  { label: "Offers", to: "/shop?sort=discount" },
];

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Gods Plan Supplement — home">
      <img src="/images/logo-icon.webp" alt="" width="62" height="44" />
      <span className="brand__name">
        <b>GODS PLAN</b>
        <span>{"SUPPLEMENT".split("").join(" ")}</span>
      </span>
    </Link>
  );
}

export default function Header({ overlay }: { overlay?: boolean }) {
  const { count, setOpen } = useCart();
  const { user } = useAuth();
  const wish = useWishlist();
  const [stuck, setStuck] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const pathname = usePathname();
  const params = useSearchParams();
  const qs = params.toString();

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Close the menu and search when the page changes (adjusting state during render, not in an effect).
  const [route, setRoute] = useState(`${pathname}?${qs}`);
  if (route !== `${pathname}?${qs}`) {
    setRoute(`${pathname}?${qs}`);
    setMenu(false);
    setSearch(false);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "/" && !/input|textarea|select/i.test(target?.tagName || "")) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Category links only belong on shopping pages; account, cart, checkout and info pages stay clean.
  const showNav =
    pathname === "/" || pathname.startsWith("/shop") || pathname.startsWith("/product");

  const isActive = (to: string) => {
    const [path, query] = to.split("?");
    if (path !== pathname) return false;
    if (!query) return !params.get("category") && !params.get("sort");
    const [k, v] = query.split("=");
    return params.get(k) === v;
  };

  return (
    <>
      <header
        className={`header ${overlay ? "header--overlay" : ""} ${overlay && stuck ? "is-stuck" : ""}`}
      >
        <div className="header__inner">
          <button
            className="icon-btn menu-btn"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
          >
            <Icon name="menu" />
          </button>
          <Brand />
          {showNav && (
            <nav className="nav" aria-label="Main">
              {NAV.map((n) => (
                <Link key={n.label} href={n.to} className={isActive(n.to) ? "active" : ""}>
                  {n.label.toUpperCase()}
                </Link>
              ))}
            </nav>
          )}
          <div className="header__actions">
            <button
              className="icon-btn"
              onClick={() => setSearch(true)}
              aria-label="Search products"
            >
              <Icon name="search" />
            </button>
            <Link
              className="icon-btn"
              href="/wishlist"
              aria-label={`Wishlist, ${wish.ids.length} items`}
            >
              <Icon name="heart" />
              {wish.ids.length > 0 && <span className="badge-dot">{wish.ids.length}</span>}
            </Link>
            <Link
              className="icon-btn header__acct"
              href="/account"
              aria-label={user ? `Account: ${user.name}` : "Log in"}
            >
              <Icon name="user" />
            </Link>
            <button
              className="icon-btn"
              onClick={() => setOpen(true)}
              aria-label={`Cart, ${count} items`}
            >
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
              <button className="icon-btn" onClick={() => setMenu(false)} aria-label="Close menu">
                <Icon name="x" />
              </button>
            </div>
            <div className="drawer__body mobile-nav">
              {NAV.map((n) => (
                <Link key={n.label} href={n.to}>
                  {n.label}
                </Link>
              ))}
              <Link href="/track">Track order</Link>
              <Link href="/account">{user ? "My account" : "Log in / Sign up"}</Link>
              {user?.role === "admin" && <Link href="/admin">Admin</Link>}
            </div>
          </aside>
        </>
      )}
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
    </>
  );
}

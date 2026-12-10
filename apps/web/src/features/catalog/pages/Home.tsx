"use client";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import HeroSlider from "../components/HeroSlider.tsx";
import ProductCard, { SectionHead } from "../components/ProductCard.tsx";
import Icon, { Stars } from "../../../shared/ui/Icon.tsx";
import type { IconName } from "../../../shared/ui/Icon.tsx";
import { useCatalog } from "../CatalogContext.tsx";
import { listings } from "../listings.ts";
import type { Product, ProductListing } from "../../../shared/types.ts";
import { productImg } from "../../../shared/lib/images.ts";

const HERO_ORDER = ["p-gnc-pro-gainer", "p-c9-mass-gainer", "p-outlast-iso"];
const BESTSELLERS = ["gnc-3kg", "c9-1kg", "out-5lb", "gnc-1kg"];
const FEATURED = ["out-2lb", "c9-3kg", "c9-500g", "gnc-3kg"];

const MARQUEE = [
  "100% AUTHENTIC — DIRECT FROM BRANDS",
  "SHIPS IN 24 HOURS",
  "EXTRA 10% OFF ON FIRST ORDER — CODE GODSPLAN10",
  "LAB-TESTED PRODUCTS",
  "FROM GOD’S PLAN GYM, SHIVAMOGGA",
];

export default function Home() {
  const { products, loading, error } = useCatalog();
  const [tab, setTab] = useState("all");
  const byId = (id: string) => products.find((p) => p.id === id);
  const hero = HERO_ORDER.map(byId).filter((p): p is Product => Boolean(p));
  const heroProducts = hero.length === 3 ? hero : products.slice(0, 3);
  const all = useMemo(() => listings(products), [products]);
  const pick = (ids: string[]) =>
    ids
      .map((id) => all.find((l) => l.variant.id === id))
      .filter((l): l is ProductListing => Boolean(l));
  const best = pick(BESTSELLERS);
  const bestShown =
    tab === "all" ? best : all.filter((l) => l.product.category === tab).slice(0, 4);
  const featured = pick(FEATURED);
  const img = (id: string) => byId(id)?.thumb || byId(id)?.image;

  useEffect(() => {
    document.title = "Gods Plan Supplement — Authentic Sports Nutrition";
  }, []);

  return (
    <>
      <HeroSlider products={heroProducts} />
      {error && (
        <div className="container" style={{ paddingTop: 24 }}>
          <p className="form-error">{error}</p>
        </div>
      )}

      <div className="marquee" aria-label="Store offers">
        <div className="marquee__track">
          {[...MARQUEE, ...MARQUEE].map((m, i) => (
            <span key={i} aria-hidden={i >= MARQUEE.length}>
              {m}
              <span>✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Featured */}
      <section className="section" style={{ paddingBottom: 40 }}>
        <div className="container">
          <SectionHead eyebrow="Handpicked" title="FEATURED PRODUCTS">
            <Link className="link-gold" href="/shop">
              View all products →
            </Link>
          </SectionHead>
          {loading ? (
            <div className="product-grid product-grid--carousel">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 470 }} />
              ))}
            </div>
          ) : (
            <div className="product-grid product-grid--carousel">
              {featured.map((l, i) => (
                <ProductCard
                  key={l.key}
                  product={l.product}
                  variant={l.variant}
                  badge={["HOT", null, "TRIAL", null][i] ?? undefined}
                />
              ))}
            </div>
          )}
          <div className="section-foot">
            <Link className="link-gold" href="/shop">
              View all products →
            </Link>
          </div>
        </div>
      </section>

      {/* Shop by goal */}
      <section className="section" style={{ paddingTop: 56 }}>
        <div className="container">
          <SectionHead eyebrow="Categories" title="SHOP BY GOAL">
            <Link className="link-gold" href="/shop">
              View all categories →
            </Link>
          </SectionHead>
          <div className="cat-grid">
            <Link
              href="/shop?category=protein"
              className="tile tile--tall"
              style={{ "--from": "#3a2a0a", "--to": "#121212", "--ts": "72px" } as CSSProperties}
            >
              <span className="tile__wm">PROTEINS</span>
              <div className="tile__copy">
                <small>Whey · Isolate · Casein</small>
                <h3>PROTEINS</h3>
                <span className="btn btn--gold btn--sm">Shop now</span>
              </div>
              {img("p-outlast-iso") && (
                <img
                  className="tile__img"
                  {...productImg(img("p-outlast-iso"), "400px")}
                  loading="lazy"
                  decoding="async"
                  alt=""
                  style={{ right: "8%", bottom: "6%", height: "74%" }}
                />
              )}
            </Link>
            <div className="cat-grid__right">
              <Link
                href="/shop?category=gainers"
                className="tile"
                style={{ "--from": "#5c0e12", "--to": "#121212" } as CSSProperties}
              >
                <span className="tile__wm">GAIN</span>
                <div className="tile__copy">
                  <small>Bulk · Strength · Size</small>
                  <h3>{"MASS\nGAINERS"}</h3>
                  <span className="btn btn--gold btn--sm">Shop now</span>
                </div>
                {img("p-c9-mass-gainer") && (
                  <img
                    className="tile__img tile__img--gainer-back"
                    {...productImg(img("p-c9-mass-gainer"), "400px")}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                )}
                {img("p-gnc-pro-gainer") && (
                  <img
                    className="tile__img tile__img--gainer-front"
                    {...productImg(img("p-gnc-pro-gainer"), "400px")}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                )}
              </Link>
              <div className="cat-grid__row">
                <Link
                  href="/shop?category=pre-workout"
                  className="tile"
                  style={
                    {
                      "--from": "#2a2a2a",
                      "--to": "#0c0c0c",
                      "--ts": "40px",
                      "--wm": "160px",
                    } as CSSProperties
                  }
                >
                  <span className="tile__wm">PUMP</span>
                  <div className="tile__copy">
                    <small>Focus · Pump</small>
                    <h3>{"ENERGY &\nPRE-WORKOUT"}</h3>
                    <span className="btn btn--gold btn--sm">Shop now</span>
                  </div>
                  <Icon name="zap" size={96} stroke={1} className="tile__icon" />
                </Link>
                <Link
                  href="/shop?category=recovery"
                  className="tile"
                  style={
                    {
                      "--from": "#2a2a2a",
                      "--to": "#0c0c0c",
                      "--ts": "40px",
                      "--wm": "160px",
                    } as CSSProperties
                  }
                >
                  <span className="tile__wm">HEAL</span>
                  <div className="tile__copy">
                    <small>BCAA · Glutamine</small>
                    <h3>{"REPAIR &\nRECOVERY"}</h3>
                    <span className="btn btn--gold btn--sm">Shop now</span>
                  </div>
                  <Icon name="refresh" size={96} stroke={1} className="tile__icon" />
                </Link>
              </div>
            </div>
          </div>
          <div className="section-foot">
            <Link className="link-gold" href="/shop">
              View all categories →
            </Link>
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <section className="trust" aria-label="Why shop with us">
        <div className="container trust__inner">
          {(
            [
              ["shield", "100% Authentic", "Sourced direct from brands"],
              ["pin", "God’s Plan Gym", "Our home in Shivamogga"],
              ["headset", "Expert Support", "Talk to a nutrition coach"],
            ] as [IconName, string, string][]
          ).map(([i, t, s]) => (
            <div className="trust__item" key={t}>
              <span className="trust__ring">
                <Icon name={i} />
              </span>
              <div>
                <b>{t}</b>
                <span>{s}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bestsellers */}
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Bestsellers" title="SHOP GODS PLAN SUPPLEMENTS">
            <div className="tabs" role="tablist">
              {[
                ["all", "ALL"],
                ["protein", "PROTEIN"],
                ["gainers", "GAINERS"],
                ["pre-workout", "PRE-WORKOUT"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={tab === k}
                  className={`tab ${tab === k ? "is-active" : ""}`}
                  onClick={() => setTab(k)}
                >
                  {l}
                </button>
              ))}
            </div>
          </SectionHead>
          {loading ? (
            <div className="product-grid product-grid--carousel">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 470 }} />
              ))}
            </div>
          ) : bestShown.length ? (
            <div className="product-grid product-grid--carousel">
              {bestShown.map((l) => (
                <ProductCard key={l.key} product={l.product} variant={l.variant} />
              ))}
            </div>
          ) : (
            <div className="panel empty">
              <h2>NEW DROPS LANDING SOON</h2>
              <p className="muted">
                We’re stocking authentic pre-workouts. Join the plan below to hear first.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Brand banner */}
      <section className="banner" aria-label="Our promise">
        <span className="banner__word" aria-hidden="true">
          GODS PLAN
        </span>
        <div className="banner__products" aria-hidden="true">
          {["p-c9-mass-gainer", "p-gnc-pro-gainer", "p-outlast-iso"].map(
            (id) =>
              img(id) && (
                <img
                  key={id}
                  {...productImg(img(id), "(max-width: 560px) 160px, 26vw")}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              ),
          )}
        </div>
        <div className="banner__foot">
          <div className="banner__text">
            <p className="banner__copy">BUILT BY FAITH. FUELED BY GOLD.</p>
            <p className="banner__desc">
              Every tub we ship is sealed, batch-verified and stored in climate-controlled
              warehouses.
            </p>
          </div>
          <Link href="/info/authenticity" className="btn btn--outline-gold">
            Our promise
          </Link>
        </div>
      </section>

      {/* Reviews */}
      <section className="section" style={{ paddingTop: 24 }}>
        <div className="container">
          <SectionHead eyebrow="Reviews" title="REAL GAINS. REAL PEOPLE." />
          <div className="reviews">
            {[
              [
                "Put on 6 kg in 10 weeks with the GNC Pro gainer. Sealed, genuine and delivered in two days.",
                "Arjun K.",
                "Bengaluru",
                "GNC Pro Weight Gainer",
              ],
              [
                "Best price I found for C9. The chocolate flavour mixes clean — no clumps. Will reorder.",
                "Sneha R.",
                "Mumbai",
                "C9 Muscle Mass Gainer",
              ],
              [
                "Iso-Natural sits light and the batch code verified on the brand site. Gods Plan is my go-to now.",
                "Rahul M.",
                "Hyderabad",
                "Outlast Iso-Natural Whey",
              ],
            ].map(([q, n, c, p]) => (
              <figure className="review" key={n} style={{ margin: 0 }}>
                <Stars value={5} size={16} />
                <q>{q}</q>
                <figcaption className="author">
                  <div>
                    <b>
                      {n} · {c}
                    </b>
                    <span>Verified buyer - {p}</span>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

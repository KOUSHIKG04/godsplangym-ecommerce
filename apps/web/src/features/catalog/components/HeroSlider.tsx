"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { useCart } from "../../cart/index.ts";
import { inr } from "../../../shared/lib/format.ts";
import type { Product } from "../../../shared/types.ts";
import { productImg } from "../../../shared/lib/images.ts";

const AUTOPLAY_MS = 5000;
// Headline in two lines: all words but the last, then the last word
const twoLines = (words: string[]) =>
  words.length > 2 ? [words.slice(0, -1).join(" "), words[words.length - 1]] : words;
const pickVariant = (p: Product) =>
  [...p.variants].sort((a, b) => b.price - a.price).find((v) => v.stock > 0) || p.variants[0];

export default function HeroSlider({ products }: { products: Product[] }) {
  const cart = useCart();
  const slides = products.slice(0, 3);
  const n = slides.length;
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState(0);
  const [animating, setAnimating] = useState(true);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLElement | null>(null);
  const start = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);

  const go = useCallback(
    (i: number) => {
      setAnimating(true);
      setIndex(((i % n) + n) % n);
    },
    [n],
  );
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  // autoplay (pauses on hover, focus, drag, hidden tab and reduced motion)
  useEffect(() => {
    if (paused || n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => {
      if (!document.hidden) next();
    }, AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, paused, next, n]);

  // swipe / drag
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (e.button !== 0 || target?.closest("a,button,input,form")) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    setAnimating(false);
    setPaused(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const el = root.current;
    if (!el) return;
    const s = start.current;
    if (!s) {
      // mouse parallax on the active product
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--tilt-y", `${x * 14}deg`);
      el.style.setProperty("--tilt-x", `${-y * 10}deg`);
      return;
    }
    const dx = e.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
      s.moved = true;
      el.setPointerCapture?.(s.id);
    }
    if (s.moved) setDrag(dx);
  };
  const endDrag = () => {
    const s = start.current;
    start.current = null;
    if (!s || !root.current) return;
    const width = root.current.offsetWidth;
    const threshold = Math.min(120, width * 0.15);
    if (drag < -threshold) next();
    else if (drag > threshold) prev();
    else setAnimating(true);
    setDrag(0);
    setPaused(false);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    }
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
      onMouseLeave={() => {
        setPaused(false);
        root.current?.style.setProperty("--tilt-y", "0deg");
        root.current?.style.setProperty("--tilt-x", "0deg");
      }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{ cursor: drag ? "grabbing" : "grab" }}
    >
      <div
        className={`hero__track ${animating ? "is-animating" : ""}`}
        style={{ transform: `translateX(calc(${-index * 100}% + ${drag}px))` }}
      >
        {slides.map((p, i) => {
          const v = pickVariant(p);
          return (
            <div
              key={p.id}
              className={`slide ${i === index ? "is-active" : ""}`}
              style={{ "--slide-bg": p.heroColor || "#1c1c1c" } as CSSProperties}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${p.name}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              <div className="slide__inner">
                <h2 className="slide__headline" aria-label={p.name}>
                  {twoLines(p.headline || [p.name]).map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </h2>
                <div className="slide__stage">
                  <div className="slide__floor" />
                  <img
                    className="slide__product"
                    {...productImg(
                      p.image,
                      "(max-width: 440px) 68vw, (max-width: 760px) 300px, (max-width: 933px) 280px, (max-width: 1533px) 30vw, 460px",
                    )}
                    alt={`${p.name} ${v.label}`}
                    draggable="false"
                    fetchPriority={i === 0 ? "high" : "auto"}
                  />
                  {p.badge && <span className="slide__tag">{p.badge}</span>}
                </div>
                <div className="slide__info">
                  <span className="slide__eyebrow">
                    {p.brand} · {p.flavor} · {v.label}
                  </span>
                  {(p.highlights?.length ?? 0) > 0 && (
                    <div className="stats">
                      {p.highlights!.map(([val, label], k) => (
                        <div key={label} style={{ display: "contents" }}>
                          {k > 0 && <span className="divider" />}
                          <div className="stat">
                            <b>{val}</b>
                            <span>{label}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="slide__cta">
                    <div className="price-block">
                      <b>{inr(v.price)}</b>
                      {v.mrp > v.price && <small>MRP {inr(v.mrp)}</small>}
                    </div>
                    <Link className="btn btn--gold" href={`/product/${p.slug}?v=${v.id}`}>
                      Shop now
                    </Link>
                    <button
                      className="btn btn--outline"
                      onClick={() => cart.add(p, v)}
                      disabled={v.stock <= 0}
                    >
                      Add to cart
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

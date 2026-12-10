"use client";
import { createContext, useContext, useDeferredValue, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api } from "../../shared/api/client.ts";
import { useStoredState } from "../../shared/lib/storage.ts";
import { useToast } from "../../shared/ui/Toast.tsx";
import type { CartItem, CartQuote, Product, ProductVariant } from "../../shared/types.ts";

interface CartContextValue {
  items: CartItem[];
  quote: CartQuote;
  pricing: boolean;
  count: number;
  coupon: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (
    product: Pick<Product, "id" | "name">,
    variant: Pick<ProductVariant, "id" | "label">,
    qty?: number,
    opts?: { silent?: boolean },
  ) => void;
  setQty: (productId: string, variantId: string, qty: number) => void;
  remove: (productId: string, variantId: string) => void;
  clear: () => void;
  applyCoupon: (code: string) => void;
}

const CartCtx = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

const EMPTY_QUOTE: CartQuote = {
  lines: [],
  errors: [],
  subtotal: 0,
  savings: 0,
  discount: 0,
  shipping: 0,
  total: 0,
  coupon: null,
  couponError: null,
};

export function CartProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [items, setItems] = useStoredState<CartItem[]>("gp_cart", []);
  const [coupon, setCoupon] = useStoredState<string>("gp_coupon", "");
  const [open, setOpen] = useState(false);

  // The server prices the cart (stock, coupons, shipping). Quick edits settle before it asks.
  const priced = { items: useDeferredValue(items), coupon: useDeferredValue(coupon) };
  const quoteQuery = useQuery({
    queryKey: ["quote", priced.items, priced.coupon],
    queryFn: () =>
      api<CartQuote>("/cart/quote", {
        method: "POST",
        body: { items: priced.items, coupon: priced.coupon },
      }),
    enabled: priced.items.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
  const quote = items.length ? (quoteQuery.data ?? EMPTY_QUOTE) : EMPTY_QUOTE;
  const pricing =
    items.length > 0 &&
    (quoteQuery.isFetching || priced.items !== items || priced.coupon !== coupon);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((s, i) => s + i.qty, 0);
    return {
      items,
      quote,
      pricing,
      count,
      coupon,
      open,
      setOpen,
      add(product, variant, qty = 1, { silent } = {}) {
        setItems((x) => {
          const found = x.find((i) => i.productId === product.id && i.variantId === variant.id);
          if (found)
            return x.map((i) => (i === found ? { ...i, qty: Math.min(10, i.qty + qty) } : i));
          return [...x, { productId: product.id, variantId: variant.id, qty }];
        });
        if (!silent) {
          toast(`Added ${product.name} (${variant.label}) to cart`);
          setOpen(true);
        }
      },
      setQty(productId, variantId, qty) {
        setItems((x) =>
          qty <= 0
            ? x.filter((i) => !(i.productId === productId && i.variantId === variantId))
            : x.map((i) =>
                i.productId === productId && i.variantId === variantId
                  ? { ...i, qty: Math.min(10, qty) }
                  : i,
              ),
        );
      },
      remove(productId, variantId) {
        setItems((x) => x.filter((i) => !(i.productId === productId && i.variantId === variantId)));
      },
      clear() {
        setItems([]);
        setCoupon("");
      },
      applyCoupon: setCoupon,
    };
  }, [items, quote, pricing, coupon, open, toast, setItems, setCoupon]);

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

"use client";
import { Suspense, useEffect } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Header from "./Header.tsx";
import Footer from "./Footer.tsx";
import { CartDrawer } from "../features/cart/index.ts";

function ScrollToTop() {
  const pathname = usePathname();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  return (
    <>
      <ScrollToTop />
      <a href="#main" className="sr-only">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <Header overlay={isHome} />
      </Suspense>
      <main id="main">{children}</main>
      <Footer />
      <CartDrawer />
    </>
  );
}

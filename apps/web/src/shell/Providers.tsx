'use client';
import type { ReactNode } from 'react';
import { ToastProvider } from '../shared/ui/Toast.tsx';
import { CatalogProvider, WishlistProvider } from '../features/catalog/index.ts';
import type { CatalogSnapshot } from '../features/catalog/index.ts';
import { AuthProvider } from '../features/account/index.ts';
import { CartProvider } from '../features/cart/index.ts';

export function Providers({ children, catalog }: { children: ReactNode; catalog?: CatalogSnapshot | null }) {
  return (
    <ToastProvider>
      <CatalogProvider initial={catalog}>
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>{children}</CartProvider>
          </WishlistProvider>
        </AuthProvider>
      </CatalogProvider>
    </ToastProvider>
  );
}

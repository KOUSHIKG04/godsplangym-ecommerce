"use client";
import { useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { makeQueryClient } from "../shared/api/query-client.ts";
import { ToastProvider } from "../shared/ui/Toast.tsx";
import { seedCatalog, WishlistProvider, type CatalogSnapshot } from "../features/catalog/index.ts";
import { CartProvider } from "../features/cart/index.ts";

export function Providers({
  children,
  catalog,
}: {
  children: ReactNode;
  catalog?: CatalogSnapshot | null;
}) {
  // One client per browser tab; the server-rendered catalogue is its first entry.
  const [queryClient] = useState(() => {
    const client = makeQueryClient();
    if (catalog) seedCatalog(client, catalog);
    return client;
  });
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WishlistProvider>
          <CartProvider>{children}</CartProvider>
        </WishlistProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

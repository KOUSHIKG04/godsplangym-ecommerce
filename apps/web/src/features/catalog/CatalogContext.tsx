"use client";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../shared/api/client.ts";
import type { Category, Product } from "../../shared/types.ts";
import type { CatalogSnapshot } from "./loadCatalog.ts";

export const catalogKey = ["catalog"] as const;

async function fetchCatalog(): Promise<CatalogSnapshot> {
  const [p, categories] = await Promise.all([
    api<{ products: Product[] }>("/products"),
    api<Category[]>("/categories"),
  ]);
  return { products: p.products, categories };
}

/** The server already rendered the catalogue: start from it instead of fetching again. */
export function seedCatalog(client: QueryClient, snapshot: CatalogSnapshot): void {
  client.setQueryData(catalogKey, snapshot);
}

export function useCatalog() {
  const query = useQuery({ queryKey: catalogKey, queryFn: fetchCatalog, staleTime: 60_000 });
  return {
    products: query.data?.products ?? [],
    categories: query.data?.categories ?? [],
    loading: query.isPending,
    error: query.error ? query.error.message || "Failed to load products." : null,
    reload: async () => {
      await query.refetch();
    },
  };
}

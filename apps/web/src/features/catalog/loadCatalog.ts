import type { Category, Product } from "../../shared/types.ts";

export interface CatalogSnapshot {
  products: Product[];
  categories: Category[];
}

const API_ORIGIN = (process.env.API_URL || "http://127.0.0.1:4000").replace(/\/$/, "");

/**
 * Server-side catalog fetch so the first HTML already has products. Returns null if the API is unreachable (the client then loads it).
 * On Vercel the layout passes `send`, which asks the API running inside this app instead of a separate server.
 */
export async function loadCatalog(
  send?: (request: Request) => Promise<Response>,
): Promise<CatalogSnapshot | null> {
  const get = async <T>(path: string): Promise<T> => {
    const headers = { Accept: "application/json" };
    const res = send
      ? await send(new Request(`http://store.internal/api${path}`, { headers }))
      : await fetch(`${API_ORIGIN}/api${path}`, {
          headers,
          next: { revalidate: 60 },
          signal: AbortSignal.timeout(3000),
        });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json() as Promise<T>;
  };
  try {
    const [p, categories] = await Promise.all([
      get<{ products: Product[] }>("/products"),
      get<Category[]>("/categories"),
    ]);
    return { products: p.products, categories };
  } catch {
    return null;
  }
}

'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../../shared/api/client.ts';
import type { Category, Product } from '../../shared/types.ts';
import type { CatalogSnapshot } from './loadCatalog.ts';

interface CatalogState {
  products: Product[];
  categories: Category[];
  loading: boolean;
  error: string | null;
}

interface CatalogContextValue extends CatalogState {
  reload: () => Promise<void>;
}

const CatalogCtx = createContext<CatalogContextValue | null>(null);

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogCtx);
  if (!ctx) throw new Error('useCatalog must be used within CatalogProvider');
  return ctx;
}

export function CatalogProvider({ children, initial }: { children: ReactNode; initial?: CatalogSnapshot | null }) {
  const [state, setState] = useState<CatalogState>(() =>
    initial ? { ...initial, loading: false, error: null } : { products: [], categories: [], loading: true, error: null },
  );
  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api<{ products: Product[] }>('/products'), api<Category[]>('/categories')]);
      setState({ products: p.products, categories: c, loading: false, error: null });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : 'Failed to load products.' }));
    }
  }, []);
  // server already rendered the catalog: skip the duplicate client fetch
  const hasInitial = Boolean(initial);
  useEffect(() => { if (!hasInitial) load(); }, [load, hasInitial]);
  const value = useMemo(() => ({ ...state, reload: load }), [state, load]);
  return <CatalogCtx.Provider value={value}>{children}</CatalogCtx.Provider>;
}

'use client';
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { api } from '../../shared/api/client.ts';
import { useStoredState } from '../../shared/lib/storage.ts';
import { useToast } from '../../shared/ui/Toast.tsx';
import { useAuth } from '../account/index.ts';

interface WishlistContextValue {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string, name?: string) => void;
}

const WishCtx = createContext<WishlistContextValue | null>(null);

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishCtx);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const [ids, setIds, loaded] = useStoredState<string[]>('gp_wishlist', []);
  const synced = useRef<string | null>(null);

  // merge local + account wishlist on login, then keep the account in sync
  useEffect(() => {
    if (!loaded) return;
    if (!user) { synced.current = null; return; }
    if (synced.current !== user.id) {
      synced.current = user.id;
      setIds((local) => [...new Set([...(user.wishlist || []), ...local])]);
    }
  }, [user, loaded]);

  useEffect(() => {
    if (user && synced.current === user.id) api('/me/wishlist', { method: 'PUT', body: { items: ids } }).catch(() => {});
  }, [ids, user]);

  const value = useMemo<WishlistContextValue>(() => ({
    ids,
    has: (id) => ids.includes(id),
    toggle(id, name) {
      setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
      toast(ids.includes(id) ? `Removed ${name || 'item'} from wishlist` : `Saved ${name || 'item'} to wishlist`);
    },
  }), [ids, toast]);

  return <WishCtx.Provider value={value}>{children}</WishCtx.Provider>;
}

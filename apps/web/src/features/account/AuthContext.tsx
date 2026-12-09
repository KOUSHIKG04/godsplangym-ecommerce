'use client';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { api, getToken, setToken } from '../../shared/api/client.ts';
import type { User } from '../../shared/types.ts';

interface RegisterForm {
  name: string;
  phone: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  setUser: Dispatch<SetStateAction<User | null>>;
  login: (identifier: string, password: string) => Promise<User>;
  register: (form: RegisterForm) => Promise<User>;
  logout: () => void;
}

const AuthCtx = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    api<{ user: User }>('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    setUser,
    async login(identifier, password) {
      const d = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: { identifier, password } });
      setToken(d.token);
      setUser(d.user);
      return d.user;
    },
    async register(form) {
      const d = await api<{ token: string; user: User }>('/auth/register', { method: 'POST', body: form });
      setToken(d.token);
      setUser(d.user);
      return d.user;
    },
    logout() {
      setToken(null);
      setUser(null);
    },
  }), [user, ready]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

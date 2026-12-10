"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../shared/api/client.ts";
import type { RegisterInput, LoginInput } from "@gods-plan/shared";
import type { User } from "../../shared/types.ts";

export const meKey = ["me"] as const;

/** The signed-in account, or null. The session itself is an HttpOnly cookie. */
async function fetchMe(): Promise<User | null> {
  try {
    return (await api<{ user: User }>("/auth/me")).user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function useAuth() {
  const client = useQueryClient();
  const me = useQuery({ queryKey: meKey, queryFn: fetchMe, staleTime: 5 * 60_000 });
  const setUser = (next: User | null | ((prev: User | null) => User | null)) =>
    client.setQueryData<User | null>(meKey, (prev) =>
      typeof next === "function" ? next(prev ?? null) : next,
    );

  const login = useMutation({
    mutationFn: (input: LoginInput) =>
      api<{ user: User }>("/auth/login", { method: "POST", body: input }),
    onSuccess: ({ user }) => setUser(user),
  });
  const register = useMutation({
    mutationFn: (input: RegisterInput) =>
      api<{ user: User }>("/auth/register", { method: "POST", body: input }),
    onSuccess: ({ user }) => setUser(user),
  });
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      setUser(null);
      // Orders and admin data belonged to that account.
      client.removeQueries({
        predicate: (q) => q.queryKey[0] !== "catalog" && q.queryKey[0] !== "me",
      });
    },
  });

  return {
    user: me.data ?? null,
    ready: !me.isPending,
    setUser,
    login: async (identifier: string, password: string) =>
      (await login.mutateAsync({ identifier, password })).user,
    register: async (form: RegisterInput) => (await register.mutateAsync(form)).user,
    logout: () => logout.mutate(),
  };
}

import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./client.ts";

/** A 4xx will not change on a retry; a dropped connection or a 5xx might. */
const retry = (failures: number, error: unknown) =>
  failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

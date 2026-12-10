import type { ApiErrorBody } from "@gods-plan/shared";

// API client. The log-in session is an HttpOnly cookie the browser sends by itself; guest order
// keys stay in localStorage so a guest can reopen and pay for their order.

const ORDER_KEYS = "gp_order_keys";
export function rememberOrderKey(orderId: string, key: string): void {
  if (typeof window === "undefined") return;
  const all = JSON.parse(localStorage.getItem(ORDER_KEYS) || "{}") as Record<string, string>;
  all[orderId] = key;
  localStorage.setItem(ORDER_KEYS, JSON.stringify(all));
}

export const orderKey = (orderId: string): string | undefined =>
  typeof window === "undefined"
    ? undefined
    : (JSON.parse(localStorage.getItem(ORDER_KEYS) || "{}") as Record<string, string>)[orderId];

export interface ApiOptions {
  method?: string;
  body?: unknown;
  orderId?: string;
}

/** Same origin: Next.js forwards /api to the API, so the session cookie is first-party. */
const API_BASE = "/api";

/** An API error with the per-field messages, keyed like "address.pincode". */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  { method = "GET", body, orderId }: ApiOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const key = orderId && orderKey(orderId);
  if (key) headers["X-Order-Key"] = key;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Cannot reach the store right now. Check your connection and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & Partial<ApiErrorBody>;
  if (!res.ok) {
    throw new ApiError(
      data.error?.message || "Something went wrong.",
      res.status,
      data.error?.fields,
    );
  }
  return data;
}

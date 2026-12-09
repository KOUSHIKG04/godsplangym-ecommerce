// API client and auth/order-key token storage.

const TOKEN_KEY = "gp_token";
const ORDER_KEYS = "gp_order_keys";

export const getToken = (): string | null =>
  typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);

export const setToken = (t: string | null): void => {
  if (typeof window === "undefined") return;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
};

export function rememberOrderKey(orderId: string, key: string): void {
  if (typeof window === "undefined") return;
  const all = JSON.parse(localStorage.getItem(ORDER_KEYS) || "{}") as Record<
    string,
    string
  >;
  all[orderId] = key;
  localStorage.setItem(ORDER_KEYS, JSON.stringify(all));
}

export const orderKey = (orderId: string): string | undefined =>
  typeof window === "undefined"
    ? undefined
    : (
        JSON.parse(localStorage.getItem(ORDER_KEYS) || "{}") as Record<
          string,
          string
        >
      )[orderId];

export interface ApiOptions {
  method?: string;
  body?: unknown;
  orderId?: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")}/api`
  : "/api";

export async function api<T = unknown>(
  path: string,
  { method = "GET", body, orderId }: ApiOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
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
    throw Object.assign(
      new Error(
        "Cannot reach the store right now. Check your connection and try again.",
      ),
      { status: 0 },
    );
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok)
    throw Object.assign(new Error(data.error || "Something went wrong."), {
      status: res.status,
      data,
    });
  return data;
}

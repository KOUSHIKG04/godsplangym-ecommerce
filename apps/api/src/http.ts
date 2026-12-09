import { loadEnv } from './db.ts';
import { ensureAdmin, readToken } from './features/auth/auth.ts';
import { findAccount } from './features/auth/repo.ts';
import { expireUnpaid } from './features/orders/orderService.ts';
import { TOO_MANY_MESSAGE } from './lib/throttle.ts';
import type { User } from './types.ts';

let bootstrapped: Promise<void> | null = null;
let lastExpiry = 0;
const EXPIRY_EVERY_MS = 60 * 1000;

/** One-time setup (env, admin account), then cancels expired unpaid orders at most once a minute. */
export async function prepareApi(): Promise<void> {
  bootstrapped ||= (async () => {
    loadEnv(); // no-op when index.ts already loaded it; needed when handlers run on their own (tests)
    await ensureAdmin();
  })().catch((err) => {
    bootstrapped = null; // retry on the next request
    throw err;
  });
  await bootstrapped;
  if (Date.now() - lastExpiry > EXPIRY_EVERY_MS) {
    lastExpiry = Date.now();
    await expireUnpaid();
  }
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export async function getRequestUser(req: Request): Promise<User | null> {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const claims = readToken(token);
  return claims ? findAccount('id', claims.sub) : null;
}

export async function requireAuthUser(req: Request): Promise<{ user: User } | { error: Response }> {
  const user = await getRequestUser(req);
  if (!user) return { error: json({ error: 'Please log in to continue.' }, 401) };
  return { user };
}

export async function requireAuthAdmin(req: Request): Promise<{ user: User } | { error: Response }> {
  const res = await requireAuthUser(req);
  if ('error' in res) return res;
  if (res.user.role !== 'admin') return { error: json({ error: 'Admins only.' }, 403) };
  return res;
}

export async function readBody<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function tooManyResponse(): Response {
  return json({ error: TOO_MANY_MESSAGE }, 429);
}

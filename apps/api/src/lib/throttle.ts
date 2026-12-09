import { must, sb } from '../db.ts';

export const clientIp = (req: Request): string =>
  req.headers.get('x-nf-client-connection-ip') ||
  req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
  'unknown';

/** Fixed-window counter kept in Postgres, so limits hold across API instances. Returns true if allowed. */
export async function allow(key: string, limit: number, windowMs: number): Promise<boolean> {
  return must(await sb().rpc('rate_limit_hit', { p_key: key, p_limit: limit, p_window_ms: windowMs })) as boolean;
}

/** Current hit count for a key without counting a new hit (0 when the window has ended). */
export async function hits(key: string): Promise<number> {
  const row = must(await sb().from('rate_limits').select('count, reset_at').eq('key', key).maybeSingle()) as
    { count: number; reset_at: string } | null;
  return row && Date.parse(row.reset_at) > Date.now() ? row.count : 0;
}

export async function clearHits(key: string): Promise<void> {
  must(await sb().from('rate_limits').delete().eq('key', key));
}

export const TOO_MANY_MESSAGE = 'Too many attempts. Please wait a few minutes and try again.';

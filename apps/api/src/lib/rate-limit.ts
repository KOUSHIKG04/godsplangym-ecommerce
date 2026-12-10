import { only, type Sql } from "./db.ts";
import { tooMany } from "./errors.ts";

export type Limit = { name: string; limit: number; windowMs: number };

export const LIMITS = {
  register: { name: "register", limit: 5, windowMs: 60 * 60 * 1000 },
  loginAccount: { name: "login", limit: 8, windowMs: 15 * 60 * 1000 },
  loginIp: { name: "login-ip", limit: 30, windowMs: 15 * 60 * 1000 },
  review: { name: "review", limit: 10, windowMs: 60 * 60 * 1000 },
  newsletter: { name: "newsletter", limit: 10, windowMs: 60 * 60 * 1000 },
  contact: { name: "contact", limit: 5, windowMs: 60 * 60 * 1000 },
  order: { name: "order", limit: 20, windowMs: 60 * 60 * 1000 },
  razorpay: { name: "rzp", limit: 30, windowMs: 15 * 60 * 1000 },
  track: { name: "track", limit: 30, windowMs: 15 * 60 * 1000 },
} satisfies Record<string, Limit>;

/** Counts one hit in Postgres, so limits hold across API instances. */
export async function hit(sql: Sql, limit: Limit, subject: string): Promise<boolean> {
  const rows = await sql<{ allowed: boolean }[]>`
    select rate_limit_hit(${`${limit.name}:${subject}`}, ${limit.limit}, ${limit.windowMs}) as allowed`;
  return only(rows).allowed;
}

/** Counts a hit and refuses the request once the limit is passed. */
export async function enforceLimit(sql: Sql, limit: Limit, subject: string): Promise<void> {
  if (!(await hit(sql, limit, subject))) throw tooMany(Math.ceil(limit.windowMs / 1000));
}

/** Current count without adding a hit (0 once the window has ended). */
export async function hits(sql: Sql, limit: Limit, subject: string): Promise<number> {
  const rows = await sql<{ count: number }[]>`
    select count from rate_limits where key = ${`${limit.name}:${subject}`} and reset_at > now()`;
  return rows[0]?.count ?? 0;
}

export async function clearHits(sql: Sql, limit: Limit, subject: string): Promise<void> {
  await sql`delete from rate_limits where key = ${`${limit.name}:${subject}`}`;
}

/** Cheap per-process ceiling in front of every route; not a substitute for enforceLimit. */
export class MemoryLimiter {
  private readonly counts = new Map<string, { count: number; resetsAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns 0 when allowed, otherwise seconds until the window resets. */
  take(key: string, now = Date.now()): number {
    if (this.counts.size > 10_000) {
      for (const [k, v] of this.counts) if (v.resetsAt <= now) this.counts.delete(k);
      if (this.counts.size > 10_000) this.counts.clear();
    }
    const entry = this.counts.get(key);
    if (!entry || entry.resetsAt <= now) {
      this.counts.set(key, { count: 1, resetsAt: now + this.windowMs });
      return 0;
    }
    entry.count += 1;
    return entry.count > this.limit ? Math.ceil((entry.resetsAt - now) / 1000) : 0;
  }
}

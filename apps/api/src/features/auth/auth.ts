// Password hashing (scrypt) and signed bearer tokens (HMAC-SHA256). No external deps.
import crypto from 'node:crypto';
import { id } from '../../db.ts';
import { findAccount, insertAccount } from './repo.ts';
import type { PublicUser, User } from '../../types.ts';

/** Creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD if it does not exist yet. */
export async function ensureAdmin(): Promise<void> {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) return;
  if (await findAccount('email', email)) return;
  const created = await insertAccount({ id: id('u_'), name: 'Store Admin', email, phone: '', role: 'admin', password: hashPassword(password), addresses: [], wishlist: [], createdAt: new Date().toISOString() });
  if (created) console.log(`Admin account ready: ${email}`);
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

interface TokenClaims {
  sub: string;
  role: User['role'];
  exp: number;
}

function tokenSecret(): string {
  const secret = process.env.TOKEN_SECRET || '';
  if (secret.length < 32) throw new Error('TOKEN_SECRET must be set to a random string of 32+ characters (see apps/api/.env.example).');
  return secret;
}

const b64 = (s: string): string => Buffer.from(s).toString('base64url');
const sign = (payload: string): string => crypto.createHmac('sha256', tokenSecret()).update(payload).digest('base64url');

export function issueToken(user: User): string {
  const payload = b64(JSON.stringify({ sub: user.id, role: user.role, exp: Date.now() + TOKEN_TTL_MS }));
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | null): TokenClaims | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as TokenClaims;
    if (data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function publicUser(u: User | null | undefined): PublicUser | null | undefined {
  return u && { id: u.id, name: u.name, email: u.email, phone: u.phone || '', role: u.role, addresses: u.addresses || [], wishlist: u.wishlist || [] };
}

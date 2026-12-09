// Accounts and wishlists against Supabase.
import { must, sb } from '../../db.ts';
import type { Address, User } from '../../types.ts';

const ACCOUNT_SELECT = '*, wishlist_items(product_id, created_at)';

interface AccountRow {
  id: string; name: string; email: string | null; phone: string | null; role: User['role'];
  password_hash: string; addresses: Address[]; created_at: string;
  wishlist_items?: { product_id: string; created_at: string }[];
}

function toUser(r: AccountRow): User {
  return {
    id: r.id,
    name: r.name,
    email: r.email ?? '',
    phone: r.phone ?? '',
    role: r.role,
    password: r.password_hash,
    addresses: r.addresses || [],
    wishlist: [...(r.wishlist_items || [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((w) => w.product_id),
    createdAt: r.created_at,
  };
}

/** Looks an account up by id, mobile number or (lower-case) email. */
export async function findAccount(by: 'id' | 'phone' | 'email', value: string): Promise<User | null> {
  if (!value) return null;
  const row = must(await sb().from('accounts').select(ACCOUNT_SELECT).eq(by, by === 'email' ? value.toLowerCase() : value).maybeSingle()) as AccountRow | null;
  return row ? toUser(row) : null;
}

export async function phoneTaken(phone: string, exceptId?: string): Promise<boolean> {
  let q = sb().from('accounts').select('id', { count: 'exact', head: true }).eq('phone', phone);
  if (exceptId) q = q.neq('id', exceptId);
  const { count } = await q;
  return (count ?? 0) > 0;
}

/** Inserts an account. Returns false when the phone or email is already registered. */
export async function insertAccount(u: User): Promise<boolean> {
  const { error } = await sb().from('accounts').insert({
    id: u.id,
    name: u.name,
    email: u.email ? u.email.toLowerCase() : null,
    phone: u.phone || null,
    role: u.role,
    password_hash: u.password,
    addresses: u.addresses,
  });
  if (error?.code === '23505') return false; // unique violation
  if (error) throw new Error(`Database error: ${error.message}`);
  return true;
}

export async function updateAccount(accountId: string, patch: { name?: string; phone?: string; addresses?: Address[] }): Promise<void> {
  must(await sb().from('accounts').update(patch).eq('id', accountId));
}

export async function setWishlist(accountId: string, productIds: string[]): Promise<string[]> {
  return must(await sb().rpc('set_wishlist', { p_account_id: accountId, p_product_ids: productIds })) as string[];
}

export async function countCustomers(): Promise<number> {
  const { count } = await sb().from('accounts').select('id', { count: 'exact', head: true }).eq('role', 'customer');
  return count ?? 0;
}

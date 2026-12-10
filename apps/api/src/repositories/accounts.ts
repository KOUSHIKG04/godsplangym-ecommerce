import type { Address, PublicUser, Role } from "@gods-plan/shared";
import { json, type Db } from "../lib/db.ts";

/** An account as stored, with its password hash. Never sent to the browser. */
export interface Account extends PublicUser {
  passwordHash: string;
  createdAt: string;
}

type Row = Omit<Account, "email" | "phone" | "wishlist"> & {
  email: string | null;
  phone: string | null;
  wishlist: string[] | null;
};

const toAccount = (row: Row): Account => ({
  ...row,
  email: row.email ?? "",
  phone: row.phone ?? "",
  addresses: row.addresses ?? [],
  wishlist: row.wishlist ?? [],
});

export const publicUser = ({
  passwordHash: _hash,
  createdAt: _created,
  ...user
}: Account): PublicUser => user;

/** Looks an account up by id, mobile number or (lower-case) email. */
export async function findAccount(
  db: Db,
  by: "id" | "phone" | "email",
  value: string,
): Promise<Account | null> {
  if (!value) return null;
  const where =
    by === "id"
      ? db`a.id = ${value}`
      : by === "phone"
        ? db`a.phone = ${value}`
        : db`lower(a.email) = ${value.toLowerCase()}`;
  const rows = await db<Row[]>`
    select a.id, a.name, a.email, a.phone, a.role, a.password_hash, a.addresses, a.created_at,
           array(select w.product_id from wishlist_items w
                  where w.account_id = a.id order by w.created_at) as wishlist
      from accounts a
     where ${where}`;
  return rows[0] ? toAccount(rows[0]) : null;
}

export async function phoneTaken(db: Db, phone: string, exceptId: string): Promise<boolean> {
  const rows =
    await db`select 1 from accounts where phone = ${phone} and id <> ${exceptId} limit 1`;
  return rows.length > 0;
}

export type NewAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  passwordHash: string;
};

/** Inserts an account. Returns false when the phone or email is already registered. */
export async function insertAccount(db: Db, account: NewAccount): Promise<boolean> {
  const rows = await db`
    insert into accounts (id, name, email, phone, role, password_hash)
    values (${account.id}, ${account.name}, ${account.email ? account.email.toLowerCase() : null},
            ${account.phone || null}, ${account.role}, ${account.passwordHash})
    on conflict do nothing
    returning id`;
  return rows.length > 0;
}

export async function updateAccount(
  db: Db,
  id: string,
  patch: { name?: string; phone?: string; addresses?: Address[] },
): Promise<void> {
  await db`
    update accounts
       set name = coalesce(${patch.name ?? null}, name),
           phone = coalesce(${patch.phone ?? null}, phone),
           addresses = coalesce(${patch.addresses ? json(db, patch.addresses) : null}::jsonb, addresses)
     where id = ${id}`;
}

export async function setWishlist(
  db: Db,
  accountId: string,
  productIds: string[],
): Promise<string[]> {
  const rows = await db<{ ids: string[] }[]>`
    select set_wishlist(${accountId}, ${productIds}::text[]) as ids`;
  return rows[0]?.ids ?? [];
}

export async function countCustomers(db: Db): Promise<number> {
  const rows = await db<
    { n: number }[]
  >`select count(*)::int as n from accounts where role = 'customer'`;
  return rows[0]?.n ?? 0;
}

import {
  PHONE_RE,
  type loginSchema,
  type profileSchema,
  type registerSchema,
} from "@gods-plan/shared";
import type { output } from "zod";
import type { Deps } from "../context.ts";
import { hashPassword, newId, verifyPassword } from "../lib/crypto.ts";
import { conflict, tooMany, unauthorized } from "../lib/errors.ts";
import { clearHits, enforceLimit, hit, hits, LIMITS } from "../lib/rate-limit.ts";
import {
  findAccount,
  insertAccount,
  phoneTaken,
  updateAccount,
  type Account,
} from "../repositories/accounts.ts";

/** Creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD if it does not exist yet. */
export async function ensureAdmin({ config, sql, log }: Deps): Promise<void> {
  const email = config.ADMIN_EMAIL?.toLowerCase();
  const password = config.ADMIN_PASSWORD;
  if (!email || !password) return;
  if (await findAccount(sql, "email", email)) return;
  const created = await insertAccount(sql, {
    id: newId("u_"),
    name: "Store Admin",
    email,
    phone: "",
    role: "admin",
    passwordHash: hashPassword(password),
  });
  if (created) log.info("admin account ready");
}

/** Customers sign up with a mobile number; email is not collected. */
export async function register(
  { sql }: Deps,
  input: output<typeof registerSchema>,
  ip: string,
): Promise<Account> {
  await enforceLimit(sql, LIMITS.register, ip);
  const id = newId("u_");
  const created = await insertAccount(sql, {
    id,
    name: input.name,
    email: "",
    phone: input.phone,
    role: "customer",
    passwordHash: hashPassword(input.password),
  });
  if (!created)
    throw conflict("An account with this mobile number already exists. Try logging in.");
  return (await findAccount(sql, "id", id))!;
}

/** Mobile number for customers; email still works for older accounts and the admin. */
export async function login(
  { sql }: Deps,
  { identifier, password }: output<typeof loginSchema>,
  ip: string,
): Promise<Account> {
  const account = `${ip}:${identifier}`;
  const [accountHits, ipHits] = await Promise.all([
    hits(sql, LIMITS.loginAccount, account),
    hits(sql, LIMITS.loginIp, ip),
  ]);
  if (accountHits >= LIMITS.loginAccount.limit || ipHits >= LIMITS.loginIp.limit) {
    throw tooMany(Math.ceil(LIMITS.loginIp.windowMs / 1000));
  }
  const user = await findAccount(sql, PHONE_RE.test(identifier) ? "phone" : "email", identifier);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await Promise.all([hit(sql, LIMITS.loginAccount, account), hit(sql, LIMITS.loginIp, ip)]);
    throw unauthorized("Mobile number or password is incorrect.");
  }
  if (accountHits) await clearHits(sql, LIMITS.loginAccount, account);
  return user;
}

export async function updateProfile(
  { sql }: Deps,
  user: Account,
  input: output<typeof profileSchema>,
): Promise<Account> {
  const patch: { name?: string; phone?: string } = {};
  if (input.name) patch.name = input.name;
  if (input.phone) {
    // The mobile number is the log-in ID, so it must stay unique.
    if (await phoneTaken(sql, input.phone, user.id)) {
      throw conflict("Another account already uses this mobile number.", {
        phone: "Another account already uses this mobile number.",
      });
    }
    patch.phone = input.phone;
  }
  if (Object.keys(patch).length) await updateAccount(sql, user.id, patch);
  return { ...user, ...patch };
}

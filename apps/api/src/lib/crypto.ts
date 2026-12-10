import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

/** Short random id such as "o_3f9a1c2b7d4e". */
export const newId = (prefix = "") => prefix + randomBytes(6).toString("hex");

export const randomToken = (bytes = 16) => randomBytesHex(bytes);

export { randomInt };

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

/** scrypt, stored as "salt:hash". Existing accounts keep working. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = scryptSync(password, salt, 64);
  const known = Buffer.from(hash, "hex");
  return known.length === test.length && timingSafeEqual(known, test);
}

export const randomBytesHex = (bytes: number) => randomBytes(bytes).toString("hex");

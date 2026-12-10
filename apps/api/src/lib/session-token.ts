import { jwtVerify, SignJWT } from "jose";
import type { Role } from "@gods-plan/shared";

export const SESSION_DAYS = 7;
const ISSUER = "gods-plan-api";

export type SessionClaims = { sub: string; role: Role };

const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSession(secret: string, claims: SessionClaims): Promise<string> {
  return new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key(secret));
}

/** The account id from a valid, unexpired token, or null. */
export async function readSession(
  secret: string,
  token: string | undefined,
): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      issuer: ISSUER,
      algorithms: ["HS256"],
    });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

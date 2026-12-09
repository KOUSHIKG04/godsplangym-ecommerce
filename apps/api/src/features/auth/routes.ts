import { id } from '../../db.ts';
import { json, readBody, requireAuthUser, tooManyResponse } from '../../http.ts';
import { allow, clearHits, clientIp, hits } from '../../lib/throttle.ts';
import { PHONE_RE, str } from '../../lib/validation.ts';
import { hashPassword, issueToken, publicUser, verifyPassword } from './auth.ts';
import { findAccount, insertAccount, phoneTaken, setWishlist, updateAccount } from './repo.ts';
import { listOrdersForAccount } from '../orders/repo.ts';
import { orderView } from '../orders/index.ts';
import type { User } from '../../types.ts';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function handleAuthRoutes(req: Request, pathname: string): Promise<Response | null> {
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    if (!(await allow(`register:${clientIp(req)}`, 5, 60 * 60 * 1000))) return tooManyResponse();
    const body = await readBody(req);
    // Customers sign up with a mobile number; email is not collected.
    const name = str(body?.name, 80);
    const phone = str(body?.phone, 15);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (name.length < 2) return json({ error: 'Please enter your name.' }, 400);
    if (!PHONE_RE.test(phone)) return json({ error: 'Enter a 10-digit Indian mobile number.' }, 400);
    if (password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400);
    const user: User = {
      id: id('u_'),
      name,
      email: '',
      phone,
      role: 'customer',
      password: hashPassword(password),
      addresses: [],
      wishlist: [],
      createdAt: new Date().toISOString(),
    };
    if (!(await insertAccount(user))) {
      return json({ error: 'An account with this mobile number already exists. Try logging in.' }, 409);
    }
    return json({ token: issueToken(user), user: publicUser(user) }, 201);
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    // Mobile number for customers; email still works for older accounts and the admin.
    const identifier = str(body?.identifier ?? body?.email, 120).toLowerCase().replace(/[\s-]/g, '').replace(/^(\+91|91)(?=[6-9]\d{9}$)/, '');
    const password = typeof body?.password === 'string' ? body.password : '';
    const ip = clientIp(req);
    const acctKey = `login:${ip}:${identifier}`;
    const ipKey = `login-ip:${ip}`;
    const [acctHits, ipHits] = await Promise.all([hits(acctKey), hits(ipKey)]);
    if (acctHits >= 8 || ipHits >= 30) return tooManyResponse();

    const isPhone = PHONE_RE.test(identifier);
    const user = identifier ? await findAccount(isPhone ? 'phone' : 'email', identifier) : null;
    if (!user || !verifyPassword(password, user.password)) {
      await Promise.all([allow(acctKey, 8, LOGIN_WINDOW_MS), allow(ipKey, 30, LOGIN_WINDOW_MS)]);
      return json({ error: 'Mobile number or password is incorrect.' }, 401);
    }
    if (acctHits) await clearHits(acctKey);
    return json({ token: issueToken(user), user: publicUser(user) });
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const auth = await requireAuthUser(req);
    if ('error' in auth) return auth.error;
    return json({ user: publicUser(auth.user) });
  }

  if (req.method === 'PATCH' && pathname === '/api/me') {
    const auth = await requireAuthUser(req);
    if ('error' in auth) return auth.error;
    const user = auth.user;
    const body = await readBody(req);
    const name = str(body?.name, 80);
    const phone = str(body?.phone, 15);
    const patch: { name?: string; phone?: string } = {};
    if (name && name.length >= 2) patch.name = name;
    if (phone) {
      if (!PHONE_RE.test(phone)) return json({ error: 'Enter a 10-digit Indian mobile number.' }, 400);
      // The mobile number is the log-in ID, so it must stay unique.
      if (await phoneTaken(phone, user.id)) {
        return json({ error: 'Another account already uses this mobile number.' }, 409);
      }
      patch.phone = phone;
    }
    if (Object.keys(patch).length) await updateAccount(user.id, patch);
    return json({ user: publicUser({ ...user, ...patch }) });
  }

  if (req.method === 'PUT' && pathname === '/api/me/wishlist') {
    const auth = await requireAuthUser(req);
    if ('error' in auth) return auth.error;
    const body = await readBody(req);
    const ids = Array.isArray(body?.items) ? (body.items as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
    const wishlist = await setWishlist(auth.user.id, [...new Set(ids)]);
    return json({ wishlist });
  }

  if (req.method === 'GET' && pathname === '/api/me/orders') {
    const auth = await requireAuthUser(req);
    if ('error' in auth) return auth.error;
    return json((await listOrdersForAccount(auth.user.id)).map(orderView));
  }

  return null;
}

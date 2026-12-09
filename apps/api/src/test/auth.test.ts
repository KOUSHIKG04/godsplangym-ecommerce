import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { loadEnv, sb } from '../db.ts';

// Runs against the Supabase project in apps/api/.env (use the local one from
// `supabase start`). Skipped when no database is configured.
loadEnv();
const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY && process.env.TOKEN_SECRET);

let handleAuthRoutes: (req: Request, pathname: string) => Promise<Response | null>;
beforeAll(async () => {
  ({ handleAuthRoutes } = await import('../features/auth/routes.ts'));
});

// A fresh number per run, so the test never clashes with earlier data.
const phone = `9${String(Date.now()).slice(-9)}`;
afterAll(async () => {
  if (configured) await sb().from('accounts').delete().eq('phone', phone);
});

let ipCounter = 0;
const post = (pathname: string, body: unknown) => {
  ipCounter += 1;
  const req = new Request(`http://local${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${Date.now() % 250}.0.${ipCounter}` },
    body: JSON.stringify(body),
  });
  return handleAuthRoutes(req, pathname) as Promise<Response>;
};

describe.skipIf(!configured)('mobile-number accounts', () => {
  test('sign-up requires a mobile number and stores no email', async () => {
    const missing = await post('/api/auth/register', { name: 'Ravi', password: 'password123' });
    expect(missing.status).toBe(400);

    const ok = await post('/api/auth/register', { name: 'Ravi', phone, password: 'password123' });
    expect(ok.status).toBe(201);
    const { user } = (await ok.json()) as { user: { phone: string; email: string } };
    expect(user.phone).toBe(phone);
    expect(user.email).toBe('');
  });

  test('a mobile number can only be registered once', async () => {
    const dup = await post('/api/auth/register', { name: 'Someone', phone, password: 'password123' });
    expect(dup.status).toBe(409);
  });

  test('log in with the mobile number, with or without +91', async () => {
    for (const identifier of [phone, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`]) {
      const res = await post('/api/auth/login', { identifier, password: 'password123' });
      expect(res.status).toBe(200);
    }
  });

  test('wrong password is rejected', async () => {
    const res = await post('/api/auth/login', { identifier: phone, password: 'nope-nope' });
    expect(res.status).toBe(401);
  });
});

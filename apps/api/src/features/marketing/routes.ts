import { id, must, sb } from '../../db.ts';
import { json, readBody, tooManyResponse } from '../../http.ts';
import { allow, clientIp } from '../../lib/throttle.ts';
import { EMAIL_RE, str } from '../../lib/validation.ts';

export async function handleMarketingRoutes(req: Request, pathname: string): Promise<Response | null> {
  if (req.method === 'POST' && pathname === '/api/newsletter') {
    if (!(await allow(`newsletter:${clientIp(req)}`, 10, 60 * 60 * 1000))) return tooManyResponse();
    const body = await readBody(req);
    const email = str(body?.email, 120).toLowerCase();
    if (!EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
    must(await sb().from('subscribers').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true }));
    return json({ ok: true, coupon: 'GODSPLAN10', message: 'You are on the plan! Use GODSPLAN10 for 10% off.' });
  }

  if (req.method === 'POST' && pathname === '/api/contact') {
    if (!(await allow(`contact:${clientIp(req)}`, 5, 60 * 60 * 1000))) return tooManyResponse();
    const body = await readBody(req);
    const msg = {
      id: id('m_'),
      name: str(body?.name, 80),
      email: str(body?.email, 120),
      message: str(body?.message, 2000),
    };
    if (msg.name.length < 2 || !EMAIL_RE.test(msg.email) || msg.message.length < 10) {
      return json({ error: 'Please fill in your name, a valid email and a message (10+ characters).' }, 400);
    }
    must(await sb().from('contact_messages').insert(msg));
    return json({ ok: true }, 201);
  }

  return null;
}

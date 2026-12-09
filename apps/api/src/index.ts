import { getUpload, loadEnv } from './db.ts';
import { json, prepareApi } from './http.ts';
import { handleAuthRoutes } from './features/auth/routes.ts';
import { handleCatalogRoutes } from './features/catalog/routes.ts';
import { handleOrderRoutes } from './features/orders/routes.ts';
import { handleMarketingRoutes } from './features/marketing/routes.ts';
import { handleAdminRoutes } from './features/admin/routes.ts';

loadEnv();
const PORT = Number(process.env.PORT) || 4000;
const WEB_ORIGIN = process.env.WEB_ORIGIN || 'http://localhost:3000';

// Public, user-independent catalog reads can be cached briefly by browsers and CDNs.
const PUBLIC_GET = /^\/api\/(categories|products(\/[^/]+)?)$/;
const PUBLIC_CACHE = 'public, max-age=30, stale-while-revalidate=300';

function withHeaders(res: Response, isApi: boolean, cacheable = false): Response {
  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isApi) {
    headers.set('Access-Control-Allow-Origin', WEB_ORIGIN);
    headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Order-Key');
    headers.set('Cache-Control', cacheable && res.status === 200 ? PUBLIC_CACHE : 'no-store');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function handleUpload(pathname: string): Promise<Response> {
  const file = decodeURIComponent(pathname.slice('/uploads/'.length));
  if (!/^[\w.-]+$/.test(file)) return new Response(null, { status: 404 });

  // Admin-uploaded product photos live in the Supabase Storage bucket "product-images".
  const hit = await getUpload(file);
  if (!hit) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(hit.buf), {
    headers: {
      'Content-Type': hit.contentType || 'application/octet-stream',
      'Cache-Control': 'public, max-age=604800, immutable',
    },
  });
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const { pathname } = url;
    const isApi = pathname.startsWith('/api/');

    if (req.method === 'OPTIONS' && isApi) {
      return withHeaders(new Response(null, { status: 204 }), true);
    }

    try {
      if (pathname.startsWith('/uploads/') && req.method === 'GET') {
        return withHeaders(await handleUpload(pathname), false);
      }

      if (req.method === 'GET' && (pathname === '/' || pathname === '/api/health')) {
        return withHeaders(json({ ok: true, service: 'gods-plan-api', runtime: 'bun' }), isApi);
      }

      if (isApi) {
        await prepareApi();
        const res =
          (await handleCatalogRoutes(req, url)) ||
          (await handleAuthRoutes(req, pathname)) ||
          (await handleOrderRoutes(req, url)) ||
          (await handleMarketingRoutes(req, pathname)) ||
          (await handleAdminRoutes(req, pathname)) ||
          json({ error: 'Not found.' }, 404);
        return withHeaders(res, true, req.method === 'GET' && PUBLIC_GET.test(pathname));
      }

      return withHeaders(json({ error: 'Not found.' }, 404), false);
    } catch (err) {
      console.error(err);
      return withHeaders(json({ error: 'Something went wrong. Please try again.' }, 500), isApi);
    }
  },
});

console.log(`Gods Plan Bun API running on http://localhost:${server.port}`);

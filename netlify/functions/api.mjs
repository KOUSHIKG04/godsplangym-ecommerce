// Netlify Function (v2, native ESM) that runs the Express API and serves admin-uploaded images.
// Data is kept in Netlify Blobs instead of the local JSON file.
import '../../server/serverless-env.js'; // must stay first
import serverless from 'serverless-http';
import { getStore } from '@netlify/blobs';
import { useRemote, hydrate, flush } from '../../server/db.js';
import app, { ensureAdmin } from '../../server/index.js';

export const config = {
  path: ['/api/*', '/uploads/*'],
  // Netlify edge rate limit per visitor IP, on top of the app's own per-action limits.
  rateLimit: { windowLimit: 180, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

useRemote({
  getData: () => getStore({ name: 'store-data', consistency: 'strong' }).get('db', { type: 'json' }),
  setData: (doc) => getStore({ name: 'store-data', consistency: 'strong' }).setJSON('db', doc),
  putUpload: (name, buf, contentType) => getStore('uploads').set(name, buf, { metadata: { contentType } }),
  getUpload: async (name) => {
    const hit = await getStore('uploads').getWithMetadata(name, { type: 'arrayBuffer' });
    return hit ? { buf: Buffer.from(hit.data), contentType: hit.metadata?.contentType } : null;
  },
});

const run = serverless(app, { binary: ['image/*'] });

/** Web Request -> Lambda-style event that serverless-http understands. */
async function toEvent(req) {
  const url = new URL(req.url);
  const query = {};
  const multi = {};
  for (const [k, v] of url.searchParams) { query[k] = v; (multi[k] ||= []).push(v); }
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  return {
    httpMethod: req.method,
    path: url.pathname,
    queryStringParameters: query,
    multiValueQueryStringParameters: multi,
    headers: Object.fromEntries(req.headers),
    body: hasBody ? Buffer.from(await req.arrayBuffer()).toString('base64') : null,
    isBase64Encoded: hasBody,
  };
}

function toResponse(r) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(r.headers || {})) headers.set(k, String(v));
  for (const [k, vs] of Object.entries(r.multiValueHeaders || {})) { headers.delete(k); for (const v of vs) headers.append(k, String(v)); }
  const body = r.statusCode === 204 || r.statusCode === 304 ? null : r.isBase64Encoded ? Buffer.from(r.body || '', 'base64') : r.body;
  return new Response(body, { status: r.statusCode, headers });
}

// One request at a time per instance, so a request never sees another one's half-applied changes.
let queue = Promise.resolve();

export default async (req, context) => {
  const event = await toEvent(req);
  const job = queue.then(async () => {
    await hydrate();
    ensureAdmin();
    const res = await run(event, context);
    await flush();
    return res;
  });
  queue = job.catch(() => {});
  return toResponse(await job);
};

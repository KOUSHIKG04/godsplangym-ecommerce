// Netlify Function that runs the Express API (and serves admin-uploaded images).
// Data is kept in Netlify Blobs instead of the local JSON file.
import serverless from 'serverless-http';
import { connectLambda, getStore } from '@netlify/blobs';

process.env.SERVERLESS = '1';
const { useRemote, hydrate, flush } = await import('../../server/db.js');
const { default: app, ensureAdmin } = await import('../../server/index.js');

const PREFIX = '/.netlify/functions/api';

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

// One request at a time per instance, so a request never sees another one's half-applied changes.
let queue = Promise.resolve();

export const handler = (event, context) => {
  connectLambda(event);
  // Requests arrive here through redirects in netlify.toml; make sure Express sees the original path.
  if (event.path?.startsWith(PREFIX)) event.path = event.path.slice(PREFIX.length) || '/';
  const job = queue.then(async () => {
    await hydrate();
    ensureAdmin();
    const res = await run(event, context);
    await flush();
    return res;
  });
  queue = job.catch(() => {});
  return job;
};

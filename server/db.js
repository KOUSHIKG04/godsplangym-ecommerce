// Tiny JSON database with two backends:
//  - file (default): server/data/db.json, written atomically; uploads in server/uploads.
//  - remote (serverless, e.g. Netlify Blobs): the whole document is loaded at the start of each
//    request with hydrate() and written back afterwards with flush() if anything changed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as seed from './seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE || path.join(here, 'data', 'db.json');
export const UPLOAD_DIR = path.join(here, 'uploads');

function initial() {
  const now = new Date().toISOString();
  return {
    meta: { secret: crypto.randomBytes(32).toString('hex'), createdAt: now },
    categories: seed.categories,
    products: seed.products.map((p) => ({ ...p, active: true, createdAt: now })),
    reviews: seed.reviews.map((r, i) => ({ id: `r${i + 1}`, ...r, verified: true, createdAt: now })),
    coupons: seed.coupons,
    users: [],
    orders: [],
    subscribers: [],
    messages: [],
  };
}

// Upgrades data saved by older versions. Returns true if anything changed.
const PNG_TO_WEBP = /^\/images\/([a-z0-9-]+)\.png$/;
function migrate(d) {
  let changed = false;
  const fix = (o, k) => { if (typeof o?.[k] === 'string' && PNG_TO_WEBP.test(o[k])) { o[k] = o[k].replace(PNG_TO_WEBP, '/images/$1.webp'); changed = true; } };
  for (const p of d.products || []) { fix(p, 'image'); fix(p, 'thumb'); }
  for (const o of d.orders || []) for (const l of o.items || []) fix(l, 'image');
  return changed;
}

let data;
let remote = null; // { getData, setData, getUpload, putUpload }
let dirty = false;

/** Switch to a remote backend (serverless). Call hydrate() before each request. */
export function useRemote(adapter) {
  remote = adapter;
  data = undefined;
}

export async function hydrate() {
  const doc = await remote.getData();
  dirty = false;
  if (doc) data = doc;
  else { data = initial(); dirty = true; }
  if (migrate(data)) dirty = true;
}

export async function flush() {
  if (remote && dirty) {
    await remote.setData(data);
    dirty = false;
  }
}

export function load() {
  if (data) return data;
  if (remote) throw new Error('Database not hydrated for this request.');
  if (fs.existsSync(DB_FILE)) {
    data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (migrate(data)) save();
  } else {
    data = initial();
    save();
  }
  return data;
}

export function save() {
  if (remote) { dirty = true; return; }
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export function db() {
  return load();
}

export function id(prefix = '') {
  return prefix + crypto.randomBytes(6).toString('hex');
}

// ---------- uploaded images ----------
export async function putUpload(name, buf, contentType) {
  if (remote) return remote.putUpload(name, buf, contentType);
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
}

/** Returns { buf, contentType } or null. Only used with a remote backend (file mode uses express.static). */
export async function getUpload(name) {
  return remote ? remote.getUpload(name) : null;
}

export const isRemote = () => Boolean(remote);

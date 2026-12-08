// Tiny JSON-file database. Data lives in server/data/db.json and is written atomically.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as seed from './seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE || path.join(here, 'data', 'db.json');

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

let data;
export function load() {
  if (data) return data;
  if (fs.existsSync(DB_FILE)) {
    data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } else {
    data = initial();
    save();
  }
  return data;
}

export function save() {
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

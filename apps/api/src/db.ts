// Supabase connection for the API. The API is the only client of the
// database: it uses the project's secret key (service_role), and every table
// has RLS on with no public access, so nothing is reachable from a browser.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import type { UploadData } from './types.ts';

export const DATA_ROOT = fs.existsSync(path.join(process.cwd(), 'apps', 'api'))
  ? path.join(process.cwd(), 'apps', 'api')
  : process.cwd();

/**
 * Loads apps/api/.env, whatever folder the API was started from. Variables
 * already set in the environment win, so hosting settings override the file.
 */
export function loadEnv(): void {
  const envFile = path.join(DATA_ROOT, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || (process.env[m[1]] ?? '') !== '') continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const BUCKET = 'product-images';
let client: SupabaseClient | null = null;

export function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see apps/api/.env.example).');
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

/** Throws on a Supabase error so route handlers fall through to the 500 handler. */
export function must<T>(res: { data: T; error: PostgrestError | null }): T {
  if (res.error) throw new Error(`Database error: ${res.error.message}`);
  return res.data;
}

/** The message of a RAISE EXCEPTION from one of our SQL functions, e.g. "OUT_OF_STOCK:GNC Pro". */
export function raised(error: PostgrestError | null, code: string): string | null {
  return error?.message?.startsWith(code) ? error.message.slice(code.length + 1) : null;
}

export function id(prefix = ''): string {
  return prefix + crypto.randomBytes(6).toString('hex');
}

// ---------- uploaded product photos (Supabase Storage) ----------
export async function putUpload(name: string, buf: Buffer, contentType: string): Promise<void> {
  const { error } = await sb().storage.from(BUCKET).upload(name, buf, { contentType, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
}

export async function getUpload(name: string): Promise<UploadData | null> {
  const { data, error } = await sb().storage.from(BUCKET).download(name);
  if (error || !data) return null;
  return { buf: Buffer.from(await data.arrayBuffer()), contentType: data.type || undefined };
}

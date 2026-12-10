// Product photos uploaded from the admin page. Supabase Storage in production, memory in the demo.
import type { Config } from "../config.ts";

export type StoredFile = { body: Uint8Array; contentType?: string };

export interface FileStore {
  put(name: string, body: Uint8Array, contentType: string): Promise<void>;
  get(name: string): Promise<StoredFile | null>;
}

const BUCKET = "product-images";

/** Calls the Storage REST API with the secret key, which never leaves this server. */
export function supabaseStorage(
  config: Pick<Config, "SUPABASE_URL" | "SUPABASE_SECRET_KEY">,
): FileStore | null {
  const url = config.SUPABASE_URL?.replace(/\/$/, "");
  const key = config.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  const headers = { apikey: key, authorization: `Bearer ${key}` };
  const object = (name: string) => `${url}/storage/v1/object/${BUCKET}/${encodeURIComponent(name)}`;
  return {
    async put(name, body, contentType) {
      const res = await fetch(object(name), {
        method: "POST",
        headers: { ...headers, "content-type": contentType, "x-upsert": "false" },
        body: body as Uint8Array<ArrayBuffer>,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Upload failed with status ${res.status}`);
    },
    async get(name) {
      const res = await fetch(object(name), { headers, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return null;
      return {
        body: new Uint8Array(await res.arrayBuffer()),
        contentType: res.headers.get("content-type") ?? undefined,
      };
    },
  };
}

export function memoryStorage(): FileStore {
  const files = new Map<string, StoredFile>();
  return {
    async put(name, body, contentType) {
      files.set(name, { body, contentType });
    },
    async get(name) {
      return files.get(name) ?? null;
    },
  };
}

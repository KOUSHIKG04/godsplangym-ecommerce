import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { createDb, type Sql } from "../src/lib/db.ts";
import { importStore, type StoreSource } from "../scripts/import-store.ts";

const MIGRATIONS = join(import.meta.dir, "../../../supabase/migrations");

/** The parts of Supabase the migrations rely on. Never used against a real project. */
const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
  );
`;

export type LocalStack = {
  sql: Sql;
  pg: PGlite;
  stop: () => Promise<void>;
};

/**
 * Postgres compiled to WebAssembly, in this process and in memory, with the real migrations applied
 * and connected as the same restricted `store_api` role the API uses in production.
 */
export async function startLocalStack(options: { seed?: StoreSource } = {}): Promise<LocalStack> {
  const pg = await PGlite.create();
  await pg.exec(SUPABASE_SHIM);
  for (const file of (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).sort()) {
    await pg.exec(await Bun.file(join(MIGRATIONS, file)).text());
  }
  await pg.exec("reset search_path; set role store_api");

  const server = new PGLiteSocketServer({ db: pg, host: "127.0.0.1", port: 0 });
  await server.start();
  const sql = createDb({
    DATABASE_URL: `postgres://postgres:postgres@${server.getServerConn()}/postgres`,
    // PGlite has exactly one session.
    DATABASE_POOL_MAX: 1,
    DATABASE_SSL: "disable",
    DATABASE_PREPARE: false,
  });
  if (options.seed) await importStore(sql, options.seed);

  return {
    sql,
    pg,
    stop: async () => {
      await sql.end({ timeout: 2 });
      await server.stop();
      await pg.close();
    },
  };
}

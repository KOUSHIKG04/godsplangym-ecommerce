import postgres from "postgres";
import type { Config } from "../config.ts";

type CustomTypes = { bigint: number; timestamp: string };
export type Sql = postgres.Sql<CustomTypes>;
export type Tx = postgres.TransactionSql<CustomTypes>;
/** Either the pool or an open transaction. */
export type Db = Sql | Tx;

type DbConfig = Pick<
  Config,
  "DATABASE_URL" | "DATABASE_POOL_MAX" | "DATABASE_SSL" | "DATABASE_PREPARE"
>;

export function createDb(config: DbConfig): Sql {
  return postgres(config.DATABASE_URL, {
    max: config.DATABASE_POOL_MAX,
    ssl: config.DATABASE_SSL === "require" ? "require" : false,
    prepare: config.DATABASE_PREPARE,
    // Supabase's pooler never answers a query sent on a connection still busy with another.
    max_pipeline: 1,
    connect_timeout: 8,
    query_timeout: 9,
    cancel_timeout: 1,
    onnotice: () => undefined,
    transform: { column: { from: postgres.toCamel } },
    types: {
      // Rupee amounts and counts stay far below 2^53.
      bigint: { to: 20, from: [20], serialize: (v: number) => String(v), parse: Number },
      // Instants become ISO strings.
      timestamp: {
        to: 1184,
        from: [1184],
        serialize: (v: string) => v,
        parse: (v: string) => new Date(v).toISOString(),
      },
    },
  });
}

export function only<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("Expected a row but the query returned none");
  return row;
}

/** The text after "CODE:" in a RAISE EXCEPTION from one of our SQL functions, or null. */
export function raised(error: unknown, code: string): string | null {
  if (!(error instanceof Error) || !error.message.startsWith(code)) return null;
  return error.message.slice(code.length + 1);
}

/** A jsonb parameter. Passing JSON.stringify(...) instead would be stored as one JSON string. */
export const json = (db: Db, value: unknown) => db.json(value as postgres.JSONValue);

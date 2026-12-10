// Loads the store into the database in DATABASE_URL: `bun run db:import` (from the repo root).
//
// Source: apps/api/data/db.json when it exists (the old JSON store, so live stock, accounts,
// orders, reviews, subscribers and messages carry over), otherwise the starter catalogue.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createDb } from "../src/lib/db.ts";
import { importStore, starterStore, type StoreSource } from "./import-store.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL in apps/api/.env first (see apps/api/.env.example).");
  process.exit(1);
}

const file = join(import.meta.dir, "../data/db.json");
const source: StoreSource = existsSync(file) ? await Bun.file(file).json() : starterStore();
console.log(`Importing from ${existsSync(file) ? file : "the starter catalogue"}`);

const sql = createDb({
  DATABASE_URL: url,
  DATABASE_POOL_MAX: 1,
  DATABASE_SSL: process.env.DATABASE_SSL === "disable" ? "disable" : "require",
  DATABASE_PREPARE: false,
});
try {
  console.log(`Done: ${await importStore(sql, source)}.`);
} finally {
  await sql.end({ timeout: 5 });
}

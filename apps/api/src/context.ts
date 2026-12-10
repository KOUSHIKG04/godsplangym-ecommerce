import type { Config } from "./config.ts";
import type { Sql } from "./lib/db.ts";
import type { Logger } from "./lib/logger.ts";
import type { PaymentGateway } from "./lib/razorpay.ts";
import type { FileStore } from "./lib/storage.ts";
import type { Account } from "./repositories/accounts.ts";

export type Deps = {
  config: Config;
  sql: Sql;
  log: Logger;
  /** Null when Razorpay keys are not set: online payment is then switched off. */
  gateway: PaymentGateway | null;
  /** Null when Supabase Storage is not set: image upload is then switched off. */
  files: FileStore | null;
};

type Bindings = { ip?: string };
type Base = { requestId: string; ip: string; user: Account | null };
export type AppEnv = { Bindings: Bindings; Variables: Base };
export type UserEnv = { Bindings: Bindings; Variables: Base & { user: Account } };

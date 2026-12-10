import { ConfigError, loadConfig, type Config } from "./config.ts";
import { createDb } from "./lib/db.ts";
import { createLogger } from "./lib/logger.ts";
import { createGateway } from "./lib/razorpay.ts";
import { supabaseStorage } from "./lib/storage.ts";
import { startServer } from "./server.ts";

function readConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(`${error.message}\n\nSee apps/api/.env.example for every setting.`);
    process.exit(1);
  }
}

const config = readConfig();
const log = createLogger(config.LOG_LEVEL);
const stop = startServer({
  config,
  log,
  sql: createDb(config),
  gateway: createGateway(config, log),
  files: supabaseStorage(config),
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    log.info("shutting down", { signal });
    void stop().finally(() => process.exit(0));
  });
}

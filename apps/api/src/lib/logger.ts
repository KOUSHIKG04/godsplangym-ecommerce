const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const;
export type LogLevel = keyof typeof LEVELS;
type Method = Exclude<LogLevel, "silent">;
type Fields = Record<string, unknown>;

export type Logger = Record<Method, (msg: string, fields?: Fields) => void>;

/** JSON lines. Callers pass ids and counts, never names, phones, tokens or request bodies. */
export function createLogger(level: LogLevel): Logger {
  const write = (name: Method) => (msg: string, fields?: Fields) => {
    if (LEVELS[name] < LEVELS[level]) return;
    const line = JSON.stringify({ time: new Date().toISOString(), level: name, msg, ...fields });
    (name === "error" ? process.stderr : process.stdout).write(`${line}\n`);
  };
  return { debug: write("debug"), info: write("info"), warn: write("warn"), error: write("error") };
}

export function errorFields(error: unknown): Fields {
  if (!(error instanceof Error)) return { error: "non-error thrown" };
  return {
    error: error.name,
    message: error.message,
    code: "code" in error ? error.code : undefined,
    stack: error.stack,
  };
}

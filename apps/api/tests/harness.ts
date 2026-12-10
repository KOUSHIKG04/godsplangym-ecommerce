import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import type { Deps } from "../src/context.ts";
import { createLogger } from "../src/lib/logger.ts";
import { checkoutSignature, type PaymentGateway } from "../src/lib/razorpay.ts";
import { memoryStorage } from "../src/lib/storage.ts";
import { ensureAdmin } from "../src/services/auth.ts";
import { starterStore } from "../scripts/import-store.ts";
import { startLocalStack, type LocalStack } from "../dev/local-stack.ts";

export const ORIGIN = "http://localhost:3000";
export const ADMIN = { email: "admin@store.test", password: "admin-password" };
export const RZP_SECRET = "test_secret_for_unit_tests";

/** Stands in for Razorpay: makes order ids and checks signatures with a known secret. */
export function fakeGateway(): PaymentGateway & { created: number } {
  const gateway = {
    keyId: "rzp_test_fakefakefake",
    created: 0,
    async createOrder() {
      gateway.created += 1;
      return { id: `order_${gateway.created}` };
    },
    verifySignature(orderId: string, paymentId: string, signature: string) {
      return checkoutSignature(RZP_SECRET, orderId, paymentId) === signature;
    },
  };
  return gateway;
}

export type Reply<T> = {
  status: number;
  headers: Headers;
  body: T & { error: { code: string; message: string; fields?: Record<string, string> } };
};

/** A browser-like client: keeps cookies and sends the store's own Origin on every request. */
export class Client {
  readonly cookies = new Map<string, string>();

  constructor(
    private readonly app: ReturnType<typeof createApp>,
    readonly ip = "10.0.0.1",
  ) {}

  async call<T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply<T>> {
    const cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await this.app.request(
      path,
      {
        method,
        headers: {
          origin: ORIGIN,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      { ip: this.ip },
    );
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const at = pair.indexOf("=");
      if (/max-age=0/i.test(line)) this.cookies.delete(pair.slice(0, at));
      else this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body: text ? JSON.parse(text) : {},
    };
  }

  get = <T = Record<string, unknown>>(path: string, headers?: Record<string, string>) =>
    this.call<T>("GET", path, undefined, headers);
  post = <T = Record<string, unknown>>(
    path: string,
    body: unknown = {},
    headers?: Record<string, string>,
  ) => this.call<T>("POST", path, body, headers);
}

export type TestApi = {
  deps: Deps;
  stack: LocalStack;
  gateway: ReturnType<typeof fakeGateway>;
  app: ReturnType<typeof createApp>;
  client: (ip?: string) => Client;
  stop: () => Promise<void>;
};

let ipCounter = 0;

/** The real app on an in-memory Postgres with the real migrations and the starter catalogue. */
export async function startTestApi(): Promise<TestApi> {
  const stack = await startLocalStack({ seed: starterStore() });
  const config = loadConfig({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: "postgres://in-process/test",
    WEB_ORIGIN: ORIGIN,
    SESSION_SECRET: "s".repeat(40),
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
  });
  const gateway = fakeGateway();
  const deps: Deps = {
    config,
    sql: stack.sql,
    log: createLogger("silent"),
    gateway,
    files: memoryStorage(),
  };
  await ensureAdmin(deps);
  const app = createApp(deps);
  return {
    deps,
    stack,
    gateway,
    app,
    // A fresh address per client keeps rate limits from leaking between tests.
    client: (ip) =>
      new Client(app, ip ?? `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`),
    stop: stack.stop,
  };
}

export const CHECKOUT = {
  customer: { name: "Ravi Kumar", email: "ravi@example.com", phone: "9845012345" },
  address: {
    line1: "12 MG Road, Jayanagar",
    city: "Shivamogga",
    state: "Karnataka",
    pincode: "577201",
  },
  paymentMethod: "online",
};

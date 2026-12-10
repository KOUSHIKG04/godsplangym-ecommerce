# Gods Plan Supplement — e-commerce store

A black and gold supplement store: shop → cart → checkout → Razorpay payment → order tracking, plus an admin dashboard. Prices are whole rupees throughout.

It uses the same stack as the gym CRM:

| Part              | What it uses                                                                       |
| ----------------- | ---------------------------------------------------------------------------------- |
| `apps/web`        | Next.js 16, React 19, TanStack Query, React Hook Form with Zod                     |
| `apps/api`        | Bun, Hono, postgres.js, jose (session cookie), Zod; Razorpay; Supabase Storage     |
| `packages/shared` | Zod schemas, types and helpers that both apps import, so they cannot drift apart   |
| Database          | Supabase Postgres (`supabase/migrations`); tests and the demo use PGlite in memory |
| Tooling           | Bun workspaces, TypeScript, ESLint, Prettier, an import-boundary check             |

The browser only ever talks to the web app. Next.js forwards `/api/*` and `/uploads/*` to the API, so the session cookie stays same-origin. Only the API talks to the database and to Supabase.

## Run it

Requires [Bun](https://bun.sh) 1.3 or newer.

```powershell
bun install
```

**Demo, no setup needed.** The API runs on an in-memory database with the starter catalogue. Admin login: `admin@store.test` / `demo-admin-pass`.

```powershell
bun run dev:demo
```

```powershell
bun run dev:web
```

Then open http://localhost:3000.

**Against your real database.** Fill in `apps/api/.env` (see below), then:

```powershell
bun run dev
```

## Configuration — `apps/api/.env`

Copy `apps/api/.env.example` to `apps/api/.env`.

- `DATABASE_URL` — Postgres connection string for the `store_api` role. Migration `20261210090000_store_api_role.sql` creates that role. Give it a password once, as the database owner: `alter role store_api with login password '...'`.
- `SESSION_SECRET` — at least 32 random characters. It signs the session cookie.
- `WEB_ORIGIN` — the storefront's address, for example `http://localhost:3000`. Writes from any other origin are refused.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` — the admin account is created from these on startup.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — set both or neither. Without them, online payment is switched off.
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY` — for admin image uploads (bucket `product-images`). Set both or neither.
- Optional: `PORT`, `DATABASE_SSL`, `DATABASE_PREPARE`.

The web app reads `API_URL` (default `http://127.0.0.1:4000`) to know where to forward `/api`.

To load the starter catalogue into a new database, or to import an old `data/db.json`:

```powershell
bun run db:import
```

## Commands

| Command                      | What it does                                                   |
| ---------------------------- | -------------------------------------------------------------- |
| `bun run dev`                | API and web in watch mode                                      |
| `bun run build`              | Build the API bundle and the Next.js app                       |
| `bun run start:api` / `:web` | Run the built apps                                             |
| `bun run test`               | Shared, API (on PGlite with the real migrations) and web tests |
| `bun run typecheck`          | TypeScript in every package                                    |
| `bun run lint`               | ESLint (no warnings allowed), then `check:architecture`        |
| `bun run check:architecture` | Checks who may import whom (`vaastu.boundaries.json`)          |
| `bun run format`             | Prettier; `format:check` only reports                          |
| `bun run images`             | Rebuild the responsive product images                          |

## How the code is laid out

- **API** (`apps/api/src`): `routes` → `services` → `repositories` → `lib`. Routes check input with the shared Zod schemas, services hold the store's rules, and repositories hold the SQL. Errors always come back as `{ error: { code, message, fields, requestId } }`.
- **Web** (`apps/web/src`): `app` (routes), `shell` (header, footer, providers), `features/*` (catalog, cart, account, orders, admin, info) and `shared`. A feature is used only through its `index.ts`.

## What's included

- **Storefront**:
  - shop with category, brand, price and stock filters plus sorting;
  - search (press `/`);
  - product pages with sizes, nutrition and reviews from verified buyers;
  - wishlist, synced to the account after login.
- **Cart and checkout**:
  - the server prices every cart: stock, coupons, and a flat ₹79 shipping;
  - coupons `GODSPLAN10` and `FIRSTGAIN` in the starter data;
  - online payment through Razorpay.
- **Orders**:
  - stock is reserved when an order is placed, and returned when it is cancelled;
  - unpaid orders expire after 30 minutes;
  - guest tracking with order number and phone (`/track`);
  - order history and saved addresses for customers.
- **Admin**:
  - stats and low-stock alerts;
  - order status updates;
  - product create, edit and hide, with image upload;
  - newsletter subscribers and contact messages.
- **Security**:
  - an HttpOnly session cookie;
  - scrypt password hashes;
  - a per-order key for guest orders;
  - rate limits on login and writes;
  - row-level security with a dedicated database role;
  - Razorpay signatures are verified on the server.

## Before going live

- Use Razorpay live keys and test one real payment end to end.
- Emails are not sent yet; confirmations are shown on screen only.
- `netlify.toml` is left over from the old Vite/Express setup and no longer works. Deploy the web app and the API as two services (for example, Vercel plus any host that runs Bun).

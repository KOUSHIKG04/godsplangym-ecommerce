# Gods Plan Supplement — e-commerce store

A full-stack store built from the Figma design: a black and gold theme, a swipeable 3D-style product hero, and a complete shop → cart → checkout → payment → order-tracking flow, plus an admin dashboard.

## Run it

Requires Node 22 or newer.

```powershell
npm run install:all
```

**Development** (API on :4000 with auto-restart, plus the Vite dev server with hot reload):

```powershell
npm run dev
```

**Production** (builds the client, then Express serves it together with the API on http://localhost:4000):

```powershell
npm run build; npm start
```

Run the tests:

```powershell
npm test
```

## Configuration — `server/.env`

Copy `server/.env.example` to `server/.env`. Set:

- `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The admin account is created from these on startup.
- Optionally `PORT`.

Log in at `/account` with the admin account to see the **Admin dashboard** link, or go to `/admin` directly.

## Deploy on Netlify

The repo is ready for Netlify: `netlify.toml` builds the React app into `client/dist`, and the Express API runs as a Netlify Function (`netlify/functions/api.mjs`). On Netlify, store data and admin-uploaded images are kept in **Netlify Blobs** instead of local files.

1. In Netlify, choose **Add new project → Import an existing project → GitHub**, and pick this repository. The build settings are read from `netlify.toml`; leave them as they are.
2. Under **Environment variables**, add `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 8 characters). The admin account is created on the first request.
3. Deploy. Every push to `main` redeploys automatically.

Limitation: the store data lives in a single Blobs entry, so two orders written at exactly the same moment from different function instances can overwrite each other. That's fine for a demo or a small shop; for real volume, move to a database such as Netlify DB/Postgres.

## What's included

- **Storefront**:
  - home page sections from the design;
  - shop with category, brand, price and stock filters plus sorting;
  - search (press `/`);
  - product pages with size variants, PIN-code check, nutrition and reviews;
  - wishlist.
- **Cart and checkout**:
  - persistent cart drawer and a free-shipping meter (free over ₹999, otherwise ₹79);
  - coupons `GODSPLAN10` (10% off, up to ₹500) and `FIRSTGAIN` (₹200 off over ₹1,999);
  - validated address form;
  - online payment or cash on delivery (COD only up to ₹10,000).
- **Orders**:
  - stock is reserved when an order is placed and returned when the order is cancelled or the payment fails;
  - order page with a status timeline and cancellation;
  - guest tracking with order number and phone (`/track`);
  - customer accounts with order history and saved addresses.
- **Admin**:
  - revenue and order stats, and low-stock alerts;
  - order status updates;
  - product create, edit and hide, with image upload and variants;
  - newsletter subscribers and contact messages.
- **Security**:
  - the server always recalculates prices; it never trusts totals sent by the client;
  - passwords are hashed with scrypt;
  - sessions use signed tokens;
  - guest orders are protected by a per-order access key.

## Before going live

- **Payments are in demo mode.** `/pay/:id` simulates the gateway; no money moves and no card or UPI data is collected. Replace it with Razorpay or Stripe: create the gateway order in `POST /api/orders/:id/pay` and verify the webhook signature before marking the order paid.
- **Data lives in `server/data/db.json`.** Delete that file to reset the store to its seed data. For real traffic, move to a database such as Postgres.
- **Emails are not sent yet.** Confirmations are shown on screen; connect an email provider for order emails.
- **Product images** are in `client/public/images`. Images uploaded through admin are saved to `server/uploads`.

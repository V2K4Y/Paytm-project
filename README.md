# PayTM

A wallet for adding money, paying another person, and keeping a history of every transfer. The repo is a Turborepo with a Next.js user app, a Next.js merchant app, an Express bank webhook, and Prisma on PostgreSQL.

New accounts start at ₹0. Bank checkout in this project is simulated: you confirm the payment inside the app, or a bank server calls the webhook. No real bank is contacted.

![Landing page](docs/screenshots/landing.png)

## Features

- Sign up and sign in with a mobile number. Passwords are hashed with bcrypt. Sessions are JWTs from NextAuth, and wallet pages are protected.
- Log out, and update your name, email, and password.
- See available, locked, and total balance.
- Search people by name or mobile number, with a short debounce, then send money.
- Peer transfers run in one database transaction. Both balances change together, or neither does. You confirm the recipient and amount before anything moves.
- Add money through a simulated bank checkout. The bank webhook checks a shared secret, validates the payload, and credits the wallet once.
- History of money sent, received, and added, with filters.
- Validation with Zod on the forms, the API, and the webhook. Loading, empty, and error states, plus toasts for success and failure.
- Basic abuse limits on sign-in, sign-up, search, transfers, deposits, and the webhook.

## Apps

| App | Path | Port | What it does |
| --- | --- | --- | --- |
| User wallet | `apps/user-app` | 3001 | Sign up, balance, add money, send, history, profile |
| Merchant | `apps/merchant-app` | 3000 | Google sign-in for a merchant profile |
| Bank webhook | `apps/bank_webhook` | 3003 | Captures a bank deposit into the wallet |

Amounts are integer paise in the database and on the API. ₹150.00 is `15000`.

## Screenshots

Dashboard after sign-up:

![Dashboard](docs/screenshots/dashboard.png)

Add money, then confirm on the simulated bank screen:

![Add money](docs/screenshots/add-money.png)

![Confirm payment](docs/screenshots/checkout.png)

Send money only after a confirmation that shows who is paid and what the balance will be:

![Confirm transfer](docs/screenshots/send-review.png)

![Transfer sent](docs/screenshots/send-success.png)

History:

![History](docs/screenshots/history.png)

Profile:

![Profile](docs/screenshots/profile.png)

The same dashboard on a phone, with the bottom navigation:

![Mobile dashboard](docs/screenshots/mobile-dashboard.png)

## Prerequisites

- Node.js 18 or newer (npm 10 is what the lockfile expects)
- PostgreSQL 14 or newer

Create the database once:

```sql
CREATE USER paytm WITH PASSWORD 'paytm';
CREATE DATABASE paytm OWNER paytm;
```

On PostgreSQL 15+, also allow that user to use the public schema:

```sql
\c paytm
GRANT ALL ON SCHEMA public TO paytm;
```

## Setup

From the repo root:

```bash
cp .env.example .env
# Edit .env. Set DATABASE_URL, NEXTAUTH_SECRET, and WEBHOOK_SECRET.

npm install
npm run setup
npm run db:migrate
```

`npm run setup` copies `.env` into the user app, the merchant app, the webhook, and `packages/db`. The merchant copy uses `NEXTAUTH_URL=http://localhost:3000`. Re-run `npm run setup` after you change the root `.env`.

Generate the Prisma client if you have not migrated yet:

```bash
npm run db:generate
```

`npm run dev` and `npm run build` also generate the client before the apps start.

## Run

All three processes:

```bash
npm run dev
```

Or one at a time:

```bash
npm run dev:user
npm run dev:merchant
npm run dev:webhook
```

Open the wallet at [http://localhost:3001](http://localhost:3001). Create two accounts, add money on the first, then search for the second and send a payment.

Merchant Google sign-in stays off until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set in `.env` and you run `npm run setup` again.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | User app, merchant app, and webhook |
| `npm run build` | Production build of every app |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Apply Prisma migrations |
| `npm run db:generate` | Generate the Prisma client |
| `npm run test:wallet` | Checks transfers, overdrafts, and deposit capture against the database |

`npm run test:wallet` needs `DATABASE_URL` and a migrated database. It creates temporary users and deletes them.

## Environment

See `.env.example`.

| Variable | Used by |
| --- | --- |
| `DATABASE_URL` | Prisma, user app, webhook |
| `NEXTAUTH_SECRET` | User and merchant session cookies |
| `NEXTAUTH_URL` | NextAuth callback URL for that app |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Merchant Google sign-in |
| `WEBHOOK_SECRET` | `x-webhook-secret` header on the bank webhook |
| `WEBHOOK_PORT` | Webhook listen port, default 3003 |
| `WEBHOOK_ALLOWED_ORIGINS` | Browser origins allowed to call the webhook |

## HTTP API

Responses look like `{ "success": true, "message": "...", "data": {} }` or `{ "success": false, "message": "..." }`.

Wallet routes below need the NextAuth session cookie, except sign-up.

| Method | Path | Body |
| --- | --- | --- |
| `POST` | `/api/signup` | `name`, `phone`, `email`, `password`, `confirmPassword` |
| `GET` | `/api/user` | Current profile |
| `PATCH` | `/api/user` | `name`, `email` |
| `POST` | `/api/user/password` | `currentPassword`, `newPassword`, `confirmPassword` |
| `GET` | `/api/balance` | Available, locked, and total paise |
| `GET` | `/api/users/search?q=` | People matching a name or number, excluding you |
| `POST` | `/api/transfer` | `to` (mobile), `amount` (rupees, up to 2 decimals), `note` |
| `POST` | `/api/onramp` | `amount` (rupees), `provider` |
| `POST` | `/api/onramp/capture` | `token` from create |
| `POST` | `/api/onramp/cancel` | `token` |

Transfers are limited to ₹1 through ₹1,00,000. The mobile number is 10 digits starting with 6, 7, 8, or 9.

### Bank webhook

`POST /hdfcWebhook` on port 3003.

```bash
curl -X POST http://localhost:3003/hdfcWebhook \
  -H "content-type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"token":"<onramp token>","user_identifier":"<user id>","amount":"<paise>"}'
```

`amount` is paise and must match the original deposit. `user_identifier` must be that user's id. A repeated call for a captured token does not credit the wallet again. `GET /health` returns ok.

## Project layout

```
apps/user-app        Next.js wallet
apps/merchant-app    Next.js merchant sign-in
apps/bank_webhook    Express webhook
packages/db          Prisma schema, migrations, transfer and settlement helpers
packages/validators  Zod schemas shared by the apps
packages/ui          Shared form and card components
```

## Production notes

Set a long random `NEXTAUTH_SECRET` and `WEBHOOK_SECRET`. Do not ship the example secrets. The rate limits live in each process's memory, so they reset on restart and are not shared across instances. Point `DATABASE_URL` at your Postgres server and run `npm run db:migrate` before starting the apps.

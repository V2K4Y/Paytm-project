# PayTM

A wallet for adding money, paying another person, and keeping a history of every transfer. The repo is a Turborepo with a Next.js user app, a Next.js merchant app, an Express bank webhook, and Prisma on PostgreSQL.

New accounts start at ₹0. Bank checkout in this project is simulated: you confirm the payment inside the app, or a bank server calls the webhook. No real bank is contacted.

![Landing page](docs/screenshots/landing.png)

## Features

- Sign up and sign in with a mobile number. Passwords are hashed with bcrypt. Sessions are JWTs from NextAuth, and wallet pages are protected.
- Log out, and update your name, email, and password.
- See available, locked, and total balance. Lock an amount with a reason so it cannot be sent, and release it when you want it back.
- Open any payment, deposit, or lock for a receipt. Alerts show money you received and money added from a bank. A monthly statement shows opening balance, money in, money out, and closing balance.
- Search people by name or mobile number, with a short debounce, then send money.
- Peer transfers run in one database transaction. Both balances change together, or neither does. You confirm the recipient and amount before anything moves.
- Add money through a simulated bank checkout. The bank webhook checks a shared secret, validates the payload, and credits the wallet once.
- History of money sent, received, added, and locked, with filters. Each row opens a receipt.
- Validation with Zod on the forms, the API, and the webhook. Loading, empty, and error states, plus toasts for success and failure.
- Basic abuse limits on sign-in, sign-up, search, transfers, deposits, and the webhook. With Redis those limits are shared by every app instance. Without Redis each process keeps its own.
- Idempotency keys on peer transfers, so a retry does not send the money twice.
- Short-lived caching of the balance you see on screen. The debit itself always reads Postgres under a row lock.

How the pieces scale, and why, is written up in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md).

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
| `npm run dev:worker` | Outbox worker |
| `npm run test` | Platform checks, then wallet checks |
| `npm run test:platform` | Rate limit, cache, metrics, and history ordering |
| `npm run test:wallet` | Transfers, overdrafts, idempotency, concurrency, and deposit capture |

`npm run test:wallet` needs `DATABASE_URL` and a migrated database. It creates temporary users and deletes them. `npm run test:platform` uses Redis when it is already running on `127.0.0.1:6379`, and still passes the in-memory checks when it is not.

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
| `DIRECT_DATABASE_URL` | Postgres URL for migrations. Same as `DATABASE_URL` when you are not using a pooler |
| `DATABASE_REPLICA_URL` | Optional read replica. User search uses it. Empty means search uses the primary |
| `REDIS_URL` | Optional Redis for shared rate limits and the balance cache |
| `PRISMA_CONNECTION_LIMIT` | Database connections per process. Default 10 |
| `METRICS_TOKEN` | If set, `/metrics` requires `Authorization: Bearer <token>` |
| `ONRAMP_EXPIRE_MINUTES` | Worker marks abandoned bank checkouts as failed after this many minutes |
| `IDEMPOTENCY_TTL_HOURS` | How long a transfer idempotency key is remembered. Default 24 |
| `WORKER_PORT` | Worker listen port, default 3004 |

`npm run dev` does not start the worker. Run `npm run dev:worker` in another terminal when you want outbox processing. The wallet still works without it: the balance cache expires in a few seconds, and abandoned checkouts simply stay in Processing until the worker runs.

## HTTP API

Responses look like `{ "success": true, "message": "...", "data": {} }` or `{ "success": false, "message": "..." }`.

Wallet routes below need the NextAuth session cookie, except sign-up, health, and metrics.

| Method | Path | Body |
| --- | --- | --- |
| `POST` | `/api/signup` | `name`, `phone`, `email`, `password`, `confirmPassword` |
| `GET` | `/api/user` | Current profile |
| `PATCH` | `/api/user` | `name`, `email` |
| `POST` | `/api/user/password` | `currentPassword`, `newPassword`, `confirmPassword` |
| `GET` | `/api/users/search?q=` | People matching a name or number, excluding you |
| `POST` | `/api/transfer` | `to` (mobile), `amount` (rupees, up to 2 decimals), `note`. Optional `Idempotency-Key` header (8–80 letters, numbers, `_`, `-`) |
| `GET` | `/api/activity?kind=&cursor=&limit=` | History page. `kind` is `all`, `sent`, `received`, `deposit`, or `hold` |
| `GET` | `/api/balance` | Available, locked, and total paise. May be served from a few-second cache |
| `GET` | `/holds` | Lock available money, or release an active lock |
| `GET` | `/statements?month=` | Monthly statement. `month` is `YYYY-MM` |
| `GET` | `/notifications` | Alerts for money received and money added |
| `GET` | `/transactions/p2p/:id` | Receipt for a peer transfer you sent or received |
| `GET` | `/transactions/onramp/:id` | Receipt for a bank transfer |
| `GET` | `/transactions/hold/:id` | Receipt for a lock, with release when it is still active |
| `GET` | `/api/health` | Database up or down. Redis is reported and is not required for a 200 |
| `GET` | `/api/metrics` | Prometheus text. Open unless `METRICS_TOKEN` is set |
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

`amount` is paise and must match the original deposit. `user_identifier` must be that user's id. A repeated call for a captured token does not credit the wallet again. `GET /health` checks the database. `GET /metrics` is the webhook's own counters.

The send-money screen mints an idempotency key when you confirm. If the response is lost and you submit the same payment again, the second call returns the original transfer and does not move money a second time. A key reused with a different amount is rejected.

## Project layout

```
apps/user-app        Next.js wallet
apps/merchant-app    Next.js merchant sign-in
apps/bank_webhook    Express webhook
apps/worker          Outbox worker
packages/db          Prisma schema, migrations, transfer and settlement helpers
packages/platform    Redis cache, shared rate limit, logs, metrics
packages/validators  Zod schemas shared by the apps
packages/ui          Shared form and card components
deploy/              Dockerfile, Compose file, and nginx config for more than one instance
```

## Production notes

Set a long random `NEXTAUTH_SECRET`, `WEBHOOK_SECRET`, and `METRICS_TOKEN`. Do not ship the example secrets. Point `DATABASE_URL` at your Postgres server and run `npm run db:migrate` before starting the apps. Set `REDIS_URL` when you run more than one instance. Sessions are JWTs, so any instance can serve any user.

To run Postgres, Redis, nginx, two app roles, and the worker together:

```bash
docker compose -f deploy/docker-compose.yml up --build --scale user-app=2 --scale bank-webhook=2
```

The wallet is then at [http://localhost](http://localhost). See [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) for the traffic target, the latency budget, and what this layout does not try to do.

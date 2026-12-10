# Scaling this wallet

This is the design of the PayTM clone in this repo, written for someone who can already build a MERN app and is learning how a money product stays correct when more than one server is running.

The code is the design. Where a box below is "not built", that is a choice, not a missing file.

## What we are sizing for

These are planning numbers, not Paytm's real traffic. They are large enough that a single Node process and "hope the database is fast" stop being enough, and small enough that one Postgres primary is still the right database.

| | |
| --- | --- |
| Registered users | 2 million |
| Daily active users | 50 thousand |
| Peak peer transfers | 200 per second |
| Peak balance reads (home, send screen, API) | 2,000 per second |
| Peak people-search | 500 per second |
| Transfer server time, p99, app and database in the same region | under 150 ms |
| Balance read, p99 | under 30 ms |
| History page, p99 | under 80 ms |

"Server time" is the time inside our processes and Postgres. The phone's network is extra and is not something this repo can remove.

A rough write rate: 200 transfers/s × about 5 row writes (two balances, one transfer, one idempotency row, one outbox row) is about 1,000 row writes/s, plus the reads those transactions do. One Postgres primary in the same region handles that. It will not handle it if every balance read also hits the primary with no cache, and it will not handle it if ten app servers each open 100 connections.

## Picture

```mermaid
flowchart LR
  phone[Phone or browser]
  edge[nginx]
  user[User app instances]
  hook[Webhook instances]
  worker[Worker]
  redis[(Redis)]
  primary[(Postgres primary)]
  replica[(Postgres replica)]

  phone --> edge
  edge --> user
  edge --> hook
  user --> redis
  hook --> redis
  worker --> redis
  user --> primary
  hook --> primary
  worker --> primary
  user --> replica
```

The merchant app is the same shape as the user app (stateless Next.js, JWT session) and is not on the money path. It is in the Compose file so the product still runs, and it is not what we scale for the numbers above.

## What already had to stay true

Money rules do not get weaker because we add servers.

- A transfer debits the sender and credits the recipient in **one database transaction**. If anything throws, neither balance changes.
- The sender's balance is decremented with `amount >= payment`, so two payments cannot both succeed when the balance only covers one.
- The two balance rows are locked with `SELECT … FOR UPDATE` in **user id order**. If A pays B and B pays A at the same time, both transactions lock the lower id first. That is what stops a deadlock.
- A bank deposit is locked by its token. A second call for a token that already succeeded returns "already" and does not credit the wallet again.
- Amounts are integer paise. Checks in Postgres reject a negative balance, a non-positive transfer, and a transfer to yourself.

The isolation level is the Postgres default, Read Committed, plus those row locks. We do not use Serializable. Serializable would abort one of two racing payments and force the app to retry. The explicit lock makes the result predictable: one payment wins, the other gets "insufficient balance".

The debit **never** reads Redis. The cache is only for the number on the screen. A stale screen can show ₹1,000 for a few seconds after you spent it. The next payment still fails closed in Postgres. That is the tradeoff: a slightly stale label, a correct ledger.

Locked money is a separate column on the same balance row. Locking moves paise from `amount` to `locked` in one transaction, and only `amount` can be sent. Each lock is a `BalanceHold` row with a reason, so the person can release that hold later. Releasing moves the paise back. The total does not change, which is why a monthly statement ignores holds when it adds up money in and money out. A retried lock uses the same idempotency pattern as a transfer. The cache for that user is deleted after the commit, and the outbox event `hold.updated` deletes it again if the process died in between.

## Stateless app servers

Sign-in stores the session in a **JWT cookie** (`session.strategy: "jwt"` in the user app). Any instance can verify it. There is no session table and no sticky sessions.

That is why nginx in `deploy/nginx.conf` can round-robin. The config puts the upstream in a variable and sets Docker's DNS as the resolver, so `docker compose up --scale user-app=2` starts sending traffic to new containers without editing nginx.

nginx **replaces** `X-Forwarded-For` with the address it actually saw. Rate limits key off that header. If we appended the client-supplied header, a caller could pretend to be a new IP on every request.

The user-app and webhook processes do not bind a published host port in Compose. Only nginx does (port 80 for the wallet, port 3003 for the bank). A client cannot skip the proxy and spoof the forwarding header.

On `SIGTERM` the webhook and the worker stop accepting connections, finish the in-flight request, disconnect Prisma and Redis, and exit. If that takes more than 10 seconds they exit anyway so a deploy does not hang. The Next.js apps disconnect the same clients from `instrumentation.ts` and let Next close the listener.

## Where time goes on a transfer

A successful payment, cache and Redis healthy, database in the same region:

| Step | Typical time | Why it is there |
| --- | --- | --- |
| Check the JWT | under 1 ms | Local signature check. No database. |
| Rate limit | 1 ms | One Redis round trip. |
| Find the recipient by mobile number | 1–3 ms | Unique index on `User.number`. This lookup uses the **primary**, so a person who just signed up can be paid immediately. |
| Transaction | 5–20 ms | Lock two balance rows, conditional debit, credit, insert the transfer, insert the idempotency row, insert the outbox row. |
| Delete cached balances | 1 ms | So the next screen read is not the old number. |
| Read the new balance for the receipt | 1–3 ms | Primary, then the cache is filled again. |

Most of the 150 ms budget is spare for a busy pool, a slow disk, or a replica that we are **not** using on this path. If this p99 goes above the budget, measure before adding boxes. The usual causes are a connection waiting for a pool slot, a missing index, or the database sitting in another region.

History is a different read. It stays on the primary on purpose. The query is "this user's latest 20", and the indexes are `(fromUserId, timestamp desc, id desc)` and the same for `toUserId`, plus `(userId, startTime desc, id desc)` for deposits. At 200 transfers/s those pages are cheap, and the person who just paid sees the row. Search is the read that is allowed to use a replica, because a brand-new name being missing for a fraction of a second does not move money.

## Database connections

Each process has its own Prisma pool. The size is `PRISMA_CONNECTION_LIMIT` (default 10), applied in `packages/db/index.ts` when the URL does not already set `connection_limit`.

The rule is arithmetic:

```text
(user instances + webhook instances + workers + merchant) × pool size
    + a few connections for migrations and ad-hoc queries
    < Postgres max_connections
```

Compose sets the pool to 5 and Postgres `max_connections` to 200. Two user apps, two webhooks, one worker, and one merchant is 30 connections. Ten user apps is still fine. A hundred user apps is not: 100 × 10 = 1,000, and Postgres will refuse new connections.

When the arithmetic stops working, put PgBouncer in front of Postgres in transaction mode and add `pgbouncer=true` to `DATABASE_URL` (Prisma then stops using prepared statements, which transaction pooling cannot keep). Point `DIRECT_DATABASE_URL` at Postgres itself. Migrations already use `directUrl` in the Prisma schema, because a pooler is a bad place to run DDL. This repo does not run PgBouncer. At the target above it would add a moving part without removing a bottleneck.

## Indexes

| Query | Index |
| --- | --- |
| Pay this mobile number | Unique btree on `User.number` |
| This user's sent payments, newest first | `(fromUserId, timestamp desc, id desc)` |
| This user's received payments | `(toUserId, timestamp desc, id desc)` |
| This user's deposits | `(userId, startTime desc, id desc)` |
| Expire abandoned checkouts | `(status, startTime)` |
| Idempotency lookup | Unique `(userId, key)` |
| Worker: oldest unprocessed outbox rows | Partial index `WHERE processedAt IS NULL` |
| Search by a fragment of a name or number | GIN trigram indexes, when `pg_trgm` can be created |

The single-column indexes that the composite ones already cover were dropped. Every extra index is a write on the transfer path, and the transfer path is the one we are protecting.

History used to be one query with `OR fromUserId = me OR toUserId = me`, then a cut at 50 rows. An `OR` across two indexes gets worse as a user accumulates years of payments, and the screen could not go past the first page. It is now two index reads (sent and received) plus deposits, merged in time order, with a cursor. "Load more" asks for rows strictly older than the last one you saw. Filters (`sent`, `received`, `added`) are applied in SQL, not by hiding rows in the browser, so a filter does not silently drop the rest of a mixed page.

The partial outbox index and the trigram indexes are in `packages/db/prisma/sql/scale-extras.sql`. Prisma's schema language cannot describe them. `npm run db:migrate` applies that file after the normal migrations. If the database user is not allowed to run `CREATE EXTENSION`, the trigram part is skipped and search still works; it just scans until someone with permission creates the extension. `pg_trgm` is what makes `contains` search able to use an index. A normal btree cannot serve `%kumar%`.

## Caching

Redis keys:

| Key | TTL | Written by | Deleted by |
| --- | --- | --- | --- |
| `cache:balance:<userId>` | 3 seconds | A balance read that missed | The transfer or deposit that just committed, and the worker |
| `rl:<limit name>` | the window (for example 60 seconds) | `INCR` | expiry |

If `REDIS_URL` is empty, or Redis errors, reads go to Postgres and rate limits fall back to a map inside that process. Commands fail fast (`connectTimeout` 300 ms, one retry) so a dead Redis cannot sit on the transfer path for seconds.

The 3 second TTL is also the bound on a race: a read can load the old balance, a transfer can delete the cache, and the read can then save the old balance again. The next read within 3 seconds might be stale. After that it misses and reads Postgres. Tightening this further (versioned cache entries, or not caching at all) is worth it only if that window shows up in support tickets. The ledger does not depend on it.

We do not cache history or search. History must be fresh, and search strings have too many keys to be a good cache at this size. The replica and the indexes are the scaling tools for those.

## Idempotency

The send screen creates one id (`crypto.randomUUID()`) for a given recipient, amount, and note, and reuses it if the request fails and you submit again. The HTTP API accepts the same value in the `Idempotency-Key` header.

Inside the transfer transaction:

1. Insert `(userId, key, hash of recipient + amount + note)` with `ON CONFLICT DO NOTHING`.
2. `SELECT … FOR UPDATE` that row.
3. If the row already points at a transfer and the hash matches, return that transfer and do not move money.
4. If the hash differs, return a conflict. The key belongs to a different payment.
5. Otherwise do the transfer and store the new transfer id on the row.

The insert and the money movement commit or roll back together. An insufficient balance rolls the key back too, so the same key can be used after the person adds money. A crash after commit still leaves the key, so the retry finds the original transfer.

Two requests with the same key: one inserts, the other waits on the unique index and then on the row lock, and sees the finished transfer. That is covered by the wallet test (8 parallel calls, one debit).

Keys older than `IDEMPOTENCY_TTL_HOURS` (default 24) are deleted by the worker. After that, the same key is a new payment. Clients should mint a new key per confirmation, which the screen already does. Do not lower this to a few minutes: a slow retry must still find the original row.

## The outbox

Cache deletion and "tell someone a payment happened" are not part of correctness of the ledger, but they should not be lost if the process dies one line after commit.

The transfer transaction inserts an `OutboxEvent` in the same commit. The worker (`apps/worker`) polls it:

- `SELECT … FOR UPDATE SKIP LOCKED` takes a row that no other worker holds. Two workers can run. A crashed worker's transaction rolls back, and the row becomes visible again.
- The handler deletes the balance cache keys. Doing it twice is harmless.
- On failure the row's `availableAt` moves forward (half a second, then 1s, 2s, … capped at a minute) and `attempts` increases. After 8 attempts it is left for an operator. It is not deleted.
- Every 60 loops the worker also fails bank checkouts that have been `Processing` longer than `ONRAMP_EXPIRE_MINUTES` (default 60), and deletes old idempotency keys.

The request path also deletes the cache after commit, so the screen is fresh without waiting for the worker. The worker is the path that still runs if that delete never happened. You can run the wallet with no worker. The cost is: the cache may be stale for up to 3 seconds, and abandoned checkouts stay `Processing` until a worker runs.

There is no Kafka and no separate queue product. The table is the queue. At 200 events/s a single worker polling every 500 ms, 20 rows at a time, keeps up. A queue service becomes worth it when many kinds of consumers need the same event, or the worker's database polling shows up in Postgres CPU. Neither is true at this target.

## Rate limits

Fixed windows, shared through Redis when it is up: `INCR` plus a TTL set on the first hit, in one Lua script so two instances cannot both think they were first.

| Action | Limit |
| --- | --- |
| Transfers | 8 / minute / user |
| People search | 30 / minute / user |
| History pages | 60 / minute / user |
| Sign-in | 20 / 10 min / IP and 8 / 10 min / phone |
| Webhook | 60 / minute / IP |

A fixed window can allow twice the limit if the calls straddle the boundary (the last second of one window and the first second of the next). That is accepted. A sliding window needs more Redis state for a limit that exists to stop accidents and trivial abuse, not a determined attacker with many IPs.

If Redis is down, each process enforces the limit alone. Ten instances then allow about ten times as many calls. The alternative is to reject all traffic when Redis is down. For this product, staying up and a bit more open is the better failure. The money locks still hold.

## Health, logs, metrics

`GET /api/health` (and `/health` on the webhook and the worker) runs `SELECT 1`. Database down returns 503, and the load balancer should stop sending traffic to that process. Redis down returns 200 with `redis: "down"`. Taking every app server out of rotation because the cache is gone would turn a cache failure into a full outage. The app still serves from Postgres.

Logs are one JSON object per line on stdout (`ts`, `level`, `msg`, `service`, and ids such as `transferId` and `userId`). They do not include passwords, webhook secrets, or the raw payment body. A process supervisor or the platform's log agent is what ships them. The repo does not embed a log vendor.

`GET /api/metrics` is Prometheus text: transfer results, transfer latency buckets, cache hits and misses, rate-limit blocks, outbox results. Each process exports its own counters. Scraping every instance is the normal setup; there is no cluster-wide aggregator in this repo. Set `METRICS_TOKEN` anywhere the port is reachable. Compose sets one. An empty token leaves the endpoint open, which is only reasonable on your own machine.

## Replicas, and sharding when one primary is not enough

`DATABASE_REPLICA_URL` opens a second Prisma client. User search uses it. If the variable is empty or equal to `DATABASE_URL`, search uses the primary client so we do not open a second pool to the same database by accident.

A replica is streaming replication: it lags the primary by milliseconds when healthy, and by seconds when it is behind. That lag is why balances, the recipient lookup on a payment, and history stay on the primary. Search can lag. A person who signed up this second might be missing from search until the replica catches up; paying them by the exact mobile number still hits the primary.

You would move history to the replica only after the primary's CPU is actually spent on those reads. The cost is the "I just paid and history is empty" moment for the length of the lag. The receipt on the payment response still comes from the primary, so the person is not told the payment failed.

**Sharding is not implemented.** At the target in the first section it would make every transfer harder and nothing faster. The trigger to shard is evidence: the primary's write I/O or CPU stays saturated with the queries above already indexed, or the working set no longer fits on one machine. For this shape of workload that is often several thousand transfers per second, or a database of hundreds of gigabytes, not 200 transfers per second.

When that day comes:

- Shard by **sender and recipient user id**, not by transfer id. The hot rows are the balance rows. Two users who pay each other must not randomly land on different disks if you can help it; a hash of `userId` is the usual split.
- A payment whose two users are on the same shard is the transaction this repo already runs.
- A payment that crosses shards cannot be one local transaction. The safe approach is a coordinator that locks in user-id order (the same deadlock rule), writes a transfer intent, debits one shard, credits the other, and marks the intent done. If the process dies in the middle, the intent is replayed. That is a saga. Building it before you have two databases is how you get two sources of truth and no extra capacity.
- Do not shard by "month of the transfer" or by region of the phone. Those make the balance, which is one row, either impossible to place or permanently cross-shard.

Until then, one primary, a replica for search, and a pool sized so app servers cannot exhaust `max_connections`, is the whole database plan.

## Failure

| What breaks | What the user sees | What still holds |
| --- | --- | --- |
| One app instance dies | Other instances keep serving. The in-flight request fails and can be retried. | The transaction rolls back, or it committed and the idempotency key makes the retry a no-op. |
| Redis dies | First calls may wait up to ~300 ms, then continue. Rate limits become per process. Balance reads hit Postgres. | Debits still lock rows in Postgres. |
| The worker dies | Screens can be up to 3 seconds stale. Old checkouts are not auto-cancelled. | Payments and deposits still commit. Events wait in `OutboxEvent`. |
| Postgres dies | Health returns 503. Payments fail with "nothing was deducted" when the transaction did not commit. | No second writer invents a balance. There is one ledger. |
| Same transfer submitted twice | The second response is the original receipt. | One debit. |
| Same deposit token delivered twice | "Already captured". | One credit. |
| Two payments race for the last rupees | One succeeds, one is insufficient. | The sum of the two balances is unchanged. The wallet test runs 10 parallel payments of ₹2 against a ₹10 balance and expects exactly 5 to win. |

Postgres failover (promoting a replica) is an operations task: repoint `DATABASE_URL`, and do not let the old primary keep accepting writes. This repo does not automate that. Running two writers against two databases would split the ledger.

## Run it

### One machine, the way the README already works

Postgres and, if you want shared limits, Redis. From the repo root:

```bash
cp .env.example .env
# Set DATABASE_URL, DIRECT_DATABASE_URL, NEXTAUTH_SECRET, WEBHOOK_SECRET.
# Set REDIS_URL=redis://127.0.0.1:6379 when Redis is running.

npm install
npm run setup
npm run db:migrate
npm run dev
npm run dev:worker   # second terminal, optional
```

`DIRECT_DATABASE_URL` should match `DATABASE_URL` until you add a pooler. Leave `DATABASE_REPLICA_URL` empty until you have a real replica. Pointing it at the same database only adds a second pool.

### Several instances

```bash
docker compose -f deploy/docker-compose.yml up --build --scale user-app=2 --scale bank-webhook=2
```

Open the wallet at [http://localhost](http://localhost). The merchant app is on port 3000. The worker's health check is on port 3004. The Compose file uses obvious dev secrets. Change them before anyone else can reach the machine.

The image is one build of the monorepo. User app, webhook, worker, and merchant are the same image with a different command, which is what you want when you scale a service: one artifact, many processes.

### Checks

```bash
npm test
```

`test:platform` checks the in-memory rate limit, cursor ordering, and the metrics text. If Redis is up on `127.0.0.1:6379` it also checks that 10 parallel calls with a limit of 5 allow exactly 5, and that a cached balance can be deleted.

`test:wallet` needs the migrated database. It checks a normal transfer, an overdraft, a self-transfer, two racing payments, one-time deposit capture, idempotency (including 8 parallel retries and a failed payment that must not consume the key), 10-way concurrent spend, stale-checkout expiry, history pages, and that the outbox worker marks those events processed.

## What this design refuses to add yet

- A second ledger or an event-sourced balance. The balance row is the balance. The transfer table is the audit trail. Two of them would need a reconciliation job we do not have a reason to write.
- Sharding, multi-region active-active, or a message bus. Each one answers a problem this traffic target does not have, and each one makes "the two balances moved together" harder.
- Caching the decision to debit. That would be fast and wrong.

When a number in the first table is no longer a plan but a measurement that the current boxes cannot meet, change the box that the measurement points at. Connection wait means the pool or PgBouncer. Primary CPU on search means the replica. Primary CPU on transfers, with these indexes, means it is time to read the sharding section again.

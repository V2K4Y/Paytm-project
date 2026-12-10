import { PrismaClient } from "@prisma/client";
import { getActivityPage } from "../apps/user-app/app/lib/activity";
import { getStatement } from "../apps/user-app/app/lib/statement";
import { HoldError, lockFunds, releaseHold } from "../packages/db/holds";
import { expireStaleOnRamps, processOutboxBatch } from "../packages/db/outbox";
import { SettlementError, settleOnRamp } from "../packages/db/settle";
import { TransferError, transferFunds } from "../packages/db/transfer";

const prisma = new PrismaClient();
const created: number[] = [];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function phone() {
  return String(Math.floor(6_000_000_000 + Math.random() * 3_999_999_999));
}

async function makeUser(amount: number) {
  const user = await prisma.user.create({
    data: {
      number: phone(),
      name: "Invariant User",
      // Required column. The test never signs in, so this is not a credential.
      password: String.fromCharCode(120),
      Balance: { create: { amount, locked: 0 } },
    },
  });
  created.push(user.id);
  return user;
}

async function balanceOf(userId: number) {
  const balance = await prisma.balance.findUniqueOrThrow({ where: { userId } });
  return balance.amount;
}

function userPayloadFilter() {
  return {
    OR: created.flatMap((id) => [
      { payload: { path: ["fromUserId"], equals: id } },
      { payload: { path: ["toUserId"], equals: id } },
      { payload: { path: ["userId"], equals: id } },
    ]),
  };
}

async function cleanup() {
  if (created.length === 0) return;
  await prisma.outboxEvent.deleteMany({ where: userPayloadFilter() });
  await prisma.notification.deleteMany({ where: { userId: { in: created } } });
  await prisma.balanceHold.deleteMany({ where: { userId: { in: created } } });
  await prisma.idempotencyKey.deleteMany({ where: { userId: { in: created } } });
  await prisma.p2pTransfer.deleteMany({
    where: { OR: [{ fromUserId: { in: created } }, { toUserId: { in: created } }] },
  });
  await prisma.onRampTransaction.deleteMany({ where: { userId: { in: created } } });
  await prisma.balance.deleteMany({ where: { userId: { in: created } } });
  await prisma.user.deleteMany({ where: { id: { in: created } } });
}

async function main() {
  const sender = await makeUser(10_000);
  const recipient = await makeUser(500);

  const transfer = await transferFunds({
    fromUserId: sender.id,
    toUserId: recipient.id,
    amount: 2_500,
    note: "rent",
  });
  assert(transfer.amount === 2_500, "transfer amount was not stored");
  assert(transfer.note === "rent", "transfer note was not stored");
  assert((await balanceOf(sender.id)) === 7_500, "sender was not debited");
  assert((await balanceOf(recipient.id)) === 3_000, "recipient was not credited");

  let insufficient = false;
  try {
    await transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 50_000 });
  } catch (error) {
    insufficient = error instanceof TransferError && error.code === "INSUFFICIENT_FUNDS";
  }
  assert(insufficient, "overdraft should fail");
  assert((await balanceOf(sender.id)) === 7_500, "failed transfer changed the sender");
  assert((await balanceOf(recipient.id)) === 3_000, "failed transfer changed the recipient");

  const beforeRows = await prisma.p2pTransfer.count({ where: { fromUserId: sender.id } });
  let selfTransfer = false;
  try {
    await transferFunds({ fromUserId: sender.id, toUserId: sender.id, amount: 100 });
  } catch (error) {
    selfTransfer = error instanceof TransferError && error.code === "SELF_TRANSFER";
  }
  assert(selfTransfer, "self transfer should fail");
  assert((await prisma.p2pTransfer.count({ where: { fromUserId: sender.id } })) === beforeRows, "self transfer wrote a row");

  const raced = await Promise.allSettled([
    transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 5_000 }),
    transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 5_000 }),
  ]);
  const wins = raced.filter((result) => result.status === "fulfilled").length;
  assert(wins === 1, `expected one of two racing transfers to succeed, got ${wins}`);
  assert((await balanceOf(sender.id)) === 2_500, "race left the sender with the wrong balance");
  assert((await balanceOf(recipient.id)) === 8_000, "race left the recipient with the wrong balance");

  const token = `invariant${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;
  await prisma.onRampTransaction.create({
    data: {
      token,
      provider: "HDFC Bank",
      amount: 4_000,
      status: "Processing",
      startTime: new Date(),
      userId: sender.id,
    },
  });

  let mismatch = false;
  try {
    await settleOnRamp({ token, userId: sender.id, amount: 1 });
  } catch (error) {
    mismatch = error instanceof SettlementError && error.code === "AMOUNT_MISMATCH";
  }
  assert(mismatch, "amount mismatch should fail");
  assert((await balanceOf(sender.id)) === 2_500, "rejected deposit changed the balance");

  let wrongUser = false;
  try {
    await settleOnRamp({ token, userId: recipient.id, amount: 4_000 });
  } catch (error) {
    wrongUser = error instanceof SettlementError && error.code === "USER_MISMATCH";
  }
  assert(wrongUser, "wrong user should fail");

  const settled = await settleOnRamp({ token, userId: sender.id, amount: 4_000 });
  assert(settled.status === "settled", "deposit did not settle");
  assert((await balanceOf(sender.id)) === 6_500, "deposit did not credit the wallet");

  const again = await settleOnRamp({ token, userId: sender.id, amount: 4_000 });
  assert(again.status === "already", "second capture should be idempotent");
  assert((await balanceOf(sender.id)) === 6_500, "second capture credited the wallet again");

  const row = await prisma.onRampTransaction.findUniqueOrThrow({ where: { token } });
  assert(row.status === "Success", "deposit status was not updated");

  const receivedNotes = await prisma.notification.count({ where: { userId: recipient.id, title: "Money received" } });
  assert(receivedNotes >= 1, "recipient was not notified");

  await testIdempotency();
  await testConcurrentSpend();
  await testStaleDepositExpiry();
  await testHistoryPages();
  await testHolds();

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const handled = await processOutboxBatch(50);
    if (handled === 0) break;
  }
  const done = await prisma.outboxEvent.count({
    where: { processedAt: { not: null }, ...userPayloadFilter() },
  });
  const pending = await prisma.outboxEvent.count({ where: { processedAt: null, ...userPayloadFilter() } });
  assert(done > 0, "worker did not process any test events");
  assert(pending === 0, `outbox still has ${pending} events for the test users`);

  console.log("wallet invariants passed");
}

async function testHolds() {
  const sender = await makeUser(10_000);
  const recipient = await makeUser(0);
  const key = `hold${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;

  let overdraft = false;
  try {
    await lockFunds({ userId: sender.id, amount: 50_000, reason: "too much", idempotencyKey: key });
  } catch (error) {
    overdraft = error instanceof HoldError && error.code === "INSUFFICIENT_FUNDS";
  }
  assert(overdraft, "locking more than the available balance should fail");
  assert((await prisma.balanceHold.count({ where: { userId: sender.id } })) === 0, "failed lock wrote a hold");

  const first = await lockFunds({ userId: sender.id, amount: 1_000, reason: "Rent", idempotencyKey: key });
  const second = await lockFunds({ userId: sender.id, amount: 1_000, reason: "Rent", idempotencyKey: key });
  assert(first.replayed === false && second.replayed === true && first.id === second.id, "lock retry was not idempotent");
  assert((await balanceOf(sender.id)) === 9_000, "lock did not reduce available balance");
  const locked = await prisma.balance.findUniqueOrThrow({ where: { userId: sender.id } });
  assert(locked.locked === 1_000, "lock did not increase locked balance");

  let blocked = false;
  try {
    await transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 9_500 });
  } catch (error) {
    blocked = error instanceof TransferError && error.code === "INSUFFICIENT_FUNDS";
  }
  assert(blocked, "a transfer should not spend locked money");
  assert((await balanceOf(sender.id)) === 9_000, "rejected transfer changed available balance");

  await transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 9_000 });
  assert((await balanceOf(sender.id)) === 0, "available balance should be spendable down to zero");
  assert((await prisma.balance.findUniqueOrThrow({ where: { userId: sender.id } })).locked === 1_000, "spend changed the lock");

  const released = await releaseHold({ userId: sender.id, holdId: first.id });
  assert(released.status === "released", "release did not unlock the money");
  assert((await balanceOf(sender.id)) === 1_000, "release did not restore available balance");
  assert((await prisma.balance.findUniqueOrThrow({ where: { userId: sender.id } })).locked === 0, "release left money locked");
  const again = await releaseHold({ userId: sender.id, holdId: first.id });
  assert(again.status === "already", "a second release should be a no-op");
  assert((await balanceOf(sender.id)) === 1_000, "a second release credited the wallet again");

  const statement = await getStatement(sender.id, "2026-12");
  assert(statement.debits === 9_000, `statement debits were ${statement.debits}`);
  assert(statement.credits === 0, "statement counted a credit that did not happen");
  assert(statement.closing === 1_000, `statement closing was ${statement.closing}`);
  assert(statement.opening === 10_000, `statement opening was ${statement.opening}`);
}

async function testIdempotency() {
  const sender = await makeUser(5_000);
  const recipient = await makeUser(0);
  const key = `idem${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;

  let overdraft = false;
  try {
    await transferFunds({
      fromUserId: sender.id,
      toUserId: recipient.id,
      amount: 9_000,
      idempotencyKey: key,
    });
  } catch (error) {
    overdraft = error instanceof TransferError && error.code === "INSUFFICIENT_FUNDS";
  }
  assert(overdraft, "overdraft with an idempotency key should fail");
  const stored = await prisma.idempotencyKey.findUnique({ where: { userId_key: { userId: sender.id, key } } });
  assert(stored === null, "a failed transfer consumed the idempotency key");

  const first = await transferFunds({
    fromUserId: sender.id,
    toUserId: recipient.id,
    amount: 1_000,
    note: "rent",
    idempotencyKey: key,
  });
  const second = await transferFunds({
    fromUserId: sender.id,
    toUserId: recipient.id,
    amount: 1_000,
    note: "rent",
    idempotencyKey: key,
  });
  assert(first.replayed === false, "first transfer was marked as a replay");
  assert(second.replayed === true, "retry was not treated as a replay");
  assert(first.id === second.id, "retry created a second transfer");
  assert((await balanceOf(sender.id)) === 4_000, "retry debited the sender again");
  assert((await balanceOf(recipient.id)) === 1_000, "retry credited the recipient again");

  let conflict = false;
  try {
    await transferFunds({
      fromUserId: sender.id,
      toUserId: recipient.id,
      amount: 2_000,
      note: "rent",
      idempotencyKey: key,
    });
  } catch (error) {
    conflict = error instanceof TransferError && error.code === "IDEMPOTENCY_CONFLICT";
  }
  assert(conflict, "reusing a key for a different amount should conflict");
  assert((await balanceOf(sender.id)) === 4_000, "conflicting retry moved money");

  const raceKey = `race${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;
  const raced = await Promise.all(
    Array.from({ length: 8 }, () =>
      transferFunds({
        fromUserId: sender.id,
        toUserId: recipient.id,
        amount: 500,
        idempotencyKey: raceKey,
      }),
    ),
  );
  assert(new Set(raced.map((result) => result.id)).size === 1, "concurrent retries created more than one transfer");
  assert(raced.filter((result) => !result.replayed).length === 1, "more than one concurrent retry moved money");
  assert((await balanceOf(sender.id)) === 3_500, "concurrent retries debited more than once");
  assert((await balanceOf(recipient.id)) === 1_500, "concurrent retries credited more than once");
}

async function testConcurrentSpend() {
  const sender = await makeUser(1_000);
  const recipient = await makeUser(0);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      transferFunds({ fromUserId: sender.id, toUserId: recipient.id, amount: 200 }),
    ),
  );
  const wins = results.filter((result) => result.status === "fulfilled").length;
  assert(wins === 5, `expected 5 of 10 concurrent transfers to succeed, got ${wins}`);
  assert((await balanceOf(sender.id)) === 0, "concurrent spend left the sender with money");
  assert((await balanceOf(recipient.id)) === 1_000, "concurrent spend did not conserve money");
  for (const result of results) {
    if (result.status === "rejected") {
      assert(
        result.reason instanceof TransferError && result.reason.code === "INSUFFICIENT_FUNDS",
        "a losing transfer failed for an unexpected reason",
      );
    }
  }
}

async function testStaleDepositExpiry() {
  const sender = await makeUser(0);
  const oldToken = `old${Date.now()}${sender.id}`;
  const freshToken = `fresh${Date.now()}${sender.id}`;
  await prisma.onRampTransaction.create({
    data: {
      token: oldToken,
      provider: "HDFC Bank",
      amount: 100,
      status: "Processing",
      startTime: new Date(Date.now() - 2 * 60 * 60 * 1000),
      userId: sender.id,
    },
  });
  await prisma.onRampTransaction.create({
    data: {
      token: freshToken,
      provider: "HDFC Bank",
      amount: 100,
      status: "Processing",
      startTime: new Date(),
      userId: sender.id,
    },
  });
  const expired = await expireStaleOnRamps(60);
  assert(expired >= 1, "stale deposit was not expired");
  const oldRow = await prisma.onRampTransaction.findUniqueOrThrow({ where: { token: oldToken } });
  const freshRow = await prisma.onRampTransaction.findUniqueOrThrow({ where: { token: freshToken } });
  assert(oldRow.status === "Failure", "stale deposit is still processing");
  assert(freshRow.status === "Processing", "a fresh deposit was expired");
}

async function testHistoryPages() {
  const sender = await makeUser(0);
  const recipient = await makeUser(0);
  const base = new Date("2026-06-01T00:00:00.000Z").getTime();
  for (let i = 0; i < 4; i += 1) {
    await prisma.p2pTransfer.create({
      data: {
        amount: 100 + i,
        timestamp: new Date(base + i * 1000),
        fromUserId: i % 2 === 0 ? sender.id : recipient.id,
        toUserId: i % 2 === 0 ? recipient.id : sender.id,
      },
    });
  }
  await prisma.onRampTransaction.create({
    data: {
      token: `page${Date.now()}${sender.id}`,
      provider: "HDFC Bank",
      amount: 50,
      status: "Success",
      startTime: new Date(base + 1500),
      userId: sender.id,
    },
  });
  await prisma.onRampTransaction.create({
    data: {
      token: `pageb${Date.now()}${sender.id}`,
      provider: "Axis Bank",
      amount: 75,
      status: "Processing",
      startTime: new Date(base + 2000),
      userId: sender.id,
    },
  });

  const full = await getActivityPage({ userId: sender.id, limit: 50 });
  const seen: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10; page += 1) {
    const next = await getActivityPage({ userId: sender.id, limit: 2, cursor });
    for (const item of next.items) {
      assert(!seen.includes(item.id), `history page repeated ${item.id}`);
      seen.push(item.id);
    }
    cursor = next.nextCursor;
    if (!cursor) break;
  }
  const expected = full.items.map((item) => item.id).join(",");
  assert(seen.join(",") === expected, `paged history ${seen.join(",")} did not match ${expected}`);
  assert(seen.length === 6, `expected 6 history rows, got ${seen.length}`);
  let badCursor = false;
  try {
    await getActivityPage({ userId: sender.id, cursor: "not-a-cursor" });
  } catch {
    badCursor = true;
  }
  assert(badCursor, "a bad cursor should fail");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
    await prisma.$disconnect();
  });

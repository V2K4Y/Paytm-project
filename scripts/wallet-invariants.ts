import { PrismaClient } from "@prisma/client";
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

async function cleanup() {
  if (created.length === 0) return;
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

  console.log("wallet invariants passed");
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

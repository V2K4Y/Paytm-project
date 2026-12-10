-- DropIndex
DROP INDEX "OnRampTransaction_status_idx";

-- DropIndex
DROP INDEX "OnRampTransaction_userId_idx";

-- DropIndex
DROP INDEX "p2pTransfer_fromUserId_idx";

-- DropIndex
DROP INDEX "p2pTransfer_timestamp_idx";

-- DropIndex
DROP INDEX "p2pTransfer_toUserId_idx";

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "IdempotencyKey" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "transferId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IdempotencyKey_createdAt_idx" ON "IdempotencyKey"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IdempotencyKey_userId_key_key" ON "IdempotencyKey"("userId", "key");

-- CreateIndex
CREATE INDEX "OutboxEvent_availableAt_id_idx" ON "OutboxEvent"("availableAt", "id");

-- CreateIndex
CREATE INDEX "OnRampTransaction_userId_startTime_id_idx" ON "OnRampTransaction"("userId", "startTime" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "OnRampTransaction_status_startTime_idx" ON "OnRampTransaction"("status", "startTime");

-- CreateIndex
CREATE INDEX "p2pTransfer_fromUserId_timestamp_id_idx" ON "p2pTransfer"("fromUserId", "timestamp" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "p2pTransfer_toUserId_timestamp_id_idx" ON "p2pTransfer"("toUserId", "timestamp" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "IdempotencyKey" ADD CONSTRAINT "IdempotencyKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "User" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "p2pTransfer" ADD COLUMN "note" TEXT;

-- CreateIndex
CREATE INDEX "p2pTransfer_fromUserId_idx" ON "p2pTransfer"("fromUserId");
CREATE INDEX "p2pTransfer_toUserId_idx" ON "p2pTransfer"("toUserId");
CREATE INDEX "p2pTransfer_timestamp_idx" ON "p2pTransfer"("timestamp");
CREATE INDEX "OnRampTransaction_userId_idx" ON "OnRampTransaction"("userId");
CREATE INDEX "OnRampTransaction_status_idx" ON "OnRampTransaction"("status");

-- Checks
ALTER TABLE "Balance" ADD CONSTRAINT "Balance_amount_nonnegative" CHECK ("amount" >= 0 AND "locked" >= 0);
ALTER TABLE "p2pTransfer" ADD CONSTRAINT "p2pTransfer_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "p2pTransfer" ADD CONSTRAINT "p2pTransfer_not_self" CHECK ("fromUserId" <> "toUserId");
ALTER TABLE "OnRampTransaction" ADD CONSTRAINT "OnRampTransaction_amount_positive" CHECK ("amount" > 0);

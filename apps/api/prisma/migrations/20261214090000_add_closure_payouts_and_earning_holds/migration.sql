-- CreateEnum
CREATE TYPE "WithdrawRequestSource" AS ENUM ('STANDARD', 'ACCOUNT_CLOSURE');

-- AlterTable
ALTER TABLE "creator_commissions" ADD COLUMN     "held_at" TIMESTAMP(3),
ADD COLUMN     "held_reason" TEXT;

-- AlterTable
ALTER TABLE "withdraw_requests" ADD COLUMN     "source" "WithdrawRequestSource" NOT NULL DEFAULT 'STANDARD';

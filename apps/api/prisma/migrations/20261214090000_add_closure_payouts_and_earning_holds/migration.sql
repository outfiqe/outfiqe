-- CreateEnum
CREATE TYPE "WithdrawRequestSource" AS ENUM ('STANDARD', 'ACCOUNT_CLOSURE');

-- AlterTable
ALTER TABLE "creator_commissions" ADD COLUMN     "held_at" TIMESTAMP(3),
ADD COLUMN     "held_reason" TEXT;

-- AlterTable
ALTER TABLE "withdraw_requests" ADD COLUMN     "source" "WithdrawRequestSource" NOT NULL DEFAULT 'STANDARD';

-- AlterTable
ALTER TABLE "account_closure_requests" ADD COLUMN     "payout_bank_account_id" UUID,
ADD COLUMN     "payout_blocked_at" TIMESTAMP(3),
ADD COLUMN     "payout_settled_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "account_closure_requests" ADD CONSTRAINT "account_closure_requests_payout_bank_account_id_fkey" FOREIGN KEY ("payout_bank_account_id") REFERENCES "bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


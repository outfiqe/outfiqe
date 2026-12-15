-- AlterTable
ALTER TABLE "account_closure_requests" ADD COLUMN     "balance_forfeited_at" TIMESTAMP(3),
ADD COLUMN     "forfeited_balance_amount" INTEGER;

-- AlterTable
ALTER TABLE "creator_commissions" ADD COLUMN     "held_for_closure_request_id" UUID;

-- CreateIndex
CREATE INDEX "creator_commissions_held_for_closure_request_id_idx" ON "creator_commissions"("held_for_closure_request_id");

-- AddForeignKey
ALTER TABLE "creator_commissions" ADD CONSTRAINT "creator_commissions_held_for_closure_request_id_fkey" FOREIGN KEY ("held_for_closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

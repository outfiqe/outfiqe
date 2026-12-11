-- CreateEnum
CREATE TYPE "ClosurePayoutNoticeOutcome" AS ENUM ('CREATED', 'PAID', 'REJECTED');

-- CreateTable
CREATE TABLE "closure_payout_detail_links" (
    "id" UUID NOT NULL,
    "closure_request_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "revoke_reason" TEXT,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "closure_payout_detail_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "closure_payout_notices" (
    "id" UUID NOT NULL,
    "withdraw_request_id" UUID NOT NULL,
    "outcome" "ClosurePayoutNoticeOutcome" NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "closure_payout_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "closure_payout_detail_links_token_hash_key" ON "closure_payout_detail_links"("token_hash");

-- CreateIndex
CREATE INDEX "closure_payout_detail_links_closure_request_id_idx" ON "closure_payout_detail_links"("closure_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "closure_payout_notices_withdraw_request_id_outcome_key" ON "closure_payout_notices"("withdraw_request_id", "outcome");

-- One active link per closure request
CREATE UNIQUE INDEX "closure_payout_detail_links_one_active_per_closure_key" ON "closure_payout_detail_links"("closure_request_id") WHERE "used_at" IS NULL AND "revoked_at" IS NULL;

-- AddForeignKey
ALTER TABLE "closure_payout_detail_links" ADD CONSTRAINT "closure_payout_detail_links_closure_request_id_fkey" FOREIGN KEY ("closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closure_payout_notices" ADD CONSTRAINT "closure_payout_notices_withdraw_request_id_fkey" FOREIGN KEY ("withdraw_request_id") REFERENCES "withdraw_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

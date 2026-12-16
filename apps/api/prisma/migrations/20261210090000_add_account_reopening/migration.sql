ALTER TYPE "AccountClosureStatus" ADD VALUE 'REOPENED';

ALTER TABLE "account_closure_requests"
ADD COLUMN "reopenable_until" TIMESTAMP(3),
ADD COLUMN "reopened_at" TIMESTAMP(3);

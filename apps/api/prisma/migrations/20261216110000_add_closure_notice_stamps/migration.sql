-- AlterTable
ALTER TABLE "account_closure_requests" ADD COLUMN     "erasure_notice_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "erasure_notice_sent_at" TIMESTAMP(3),
ADD COLUMN     "reopen_reminder_sent_at" TIMESTAMP(3);


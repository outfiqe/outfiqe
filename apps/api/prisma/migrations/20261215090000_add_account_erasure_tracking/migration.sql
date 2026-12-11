CREATE TYPE "AccountErasureStepName" AS ENUM ('PERSONAL_EXTRAS', 'FILE_DELETION', 'CACHE_REFRESH');

ALTER TABLE "account_closure_requests" ADD COLUMN "erasure_claimed_at" TIMESTAMP(3);

CREATE TABLE "account_erasure_steps" (
    "id" UUID NOT NULL,
    "closure_request_id" UUID NOT NULL,
    "step" "AccountErasureStepName" NOT NULL,
    "done_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "next_attempt_at" TIMESTAMP(3),
    "alerted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_erasure_steps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "file_deletion_queue" (
    "id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "closure_request_id" UUID,
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,

    CONSTRAINT "file_deletion_queue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "account_erasure_steps_closure_request_id_step_key" ON "account_erasure_steps"("closure_request_id", "step");
CREATE INDEX "account_erasure_steps_done_at_next_attempt_at_idx" ON "account_erasure_steps"("done_at", "next_attempt_at");
CREATE UNIQUE INDEX "file_deletion_queue_storage_key_key" ON "file_deletion_queue"("storage_key");
CREATE INDEX "file_deletion_queue_done_at_queued_at_idx" ON "file_deletion_queue"("done_at", "queued_at");
CREATE INDEX "file_deletion_queue_closure_request_id_idx" ON "file_deletion_queue"("closure_request_id");

ALTER TABLE "account_erasure_steps" ADD CONSTRAINT "account_erasure_steps_closure_request_id_fkey" FOREIGN KEY ("closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "file_deletion_queue" ADD CONSTRAINT "file_deletion_queue_closure_request_id_fkey" FOREIGN KEY ("closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

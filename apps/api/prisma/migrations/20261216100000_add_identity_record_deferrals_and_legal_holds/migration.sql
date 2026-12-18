-- CreateEnum
CREATE TYPE "AccountErasureStatus" AS ENUM ('IN_PROGRESS', 'PAUSED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ExternalDeletionService" AS ENUM ('POSTHOG');

-- CreateEnum
CREATE TYPE "ExternalDeletionStatus" AS ENUM ('PENDING', 'DONE', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "LegalHoldTarget" AS ENUM ('CREATOR_LOOK', 'OUTFIT_BUILD', 'OUTFIT_PHOTO', 'USER');

-- CreateEnum
CREATE TYPE "LegalHoldReason" AS ENUM ('COPYRIGHT_COMPLAINT', 'FRAUD_INVESTIGATION', 'LEGAL_DEMAND', 'LIVE_DISPUTE');

-- CreateEnum
CREATE TYPE "LegalHoldStatus" AS ENUM ('ACTIVE', 'RELEASED');

-- AlterTable
ALTER TABLE "account_closure_requests" ADD COLUMN     "erasure_status" "AccountErasureStatus";

-- CreateTable
CREATE TABLE "closed_account_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "closure_request_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purge_after" TIMESTAMP(3),

    CONSTRAINT "closed_account_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_deletion_requests" (
    "id" UUID NOT NULL,
    "closure_request_id" UUID NOT NULL,
    "service" "ExternalDeletionService" NOT NULL,
    "status" "ExternalDeletionStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "done_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "external_deletion_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_holds" (
    "id" UUID NOT NULL,
    "target_type" "LegalHoldTarget" NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" "LegalHoldReason" NOT NULL,
    "note" TEXT NOT NULL,
    "status" "LegalHoldStatus" NOT NULL DEFAULT 'ACTIVE',
    "review_due_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_at" TIMESTAMP(3),
    "released_by_id" UUID,
    "release_note" TEXT,

    CONSTRAINT "legal_holds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "closed_account_identities_user_id_key" ON "closed_account_identities"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "closed_account_identities_closure_request_id_key" ON "closed_account_identities"("closure_request_id");

-- CreateIndex
CREATE INDEX "closed_account_identities_purge_after_idx" ON "closed_account_identities"("purge_after");

-- CreateIndex
CREATE UNIQUE INDEX "external_deletion_requests_closure_request_id_service_key" ON "external_deletion_requests"("closure_request_id", "service");

-- CreateIndex
CREATE INDEX "legal_holds_target_type_target_id_status_idx" ON "legal_holds"("target_type", "target_id", "status");

-- CreateIndex
CREATE INDEX "legal_holds_status_review_due_at_idx" ON "legal_holds"("status", "review_due_at");

-- AddForeignKey
ALTER TABLE "closed_account_identities" ADD CONSTRAINT "closed_account_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closed_account_identities" ADD CONSTRAINT "closed_account_identities_closure_request_id_fkey" FOREIGN KEY ("closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_deletion_requests" ADD CONSTRAINT "external_deletion_requests_closure_request_id_fkey" FOREIGN KEY ("closure_request_id") REFERENCES "account_closure_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "legal_holds_one_active_hold_per_target_idx" ON "legal_holds"("target_type", "target_id") WHERE "status" = 'ACTIVE';

INSERT INTO "permissions" ("key", "label", "group") VALUES
  ('platform:legal-holds:manage', 'Open, view, extend and release legal holds on content', 'Compliance'),
  ('platform:identity-records:read', 'View the restricted identity record of an erased account', 'Compliance')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_key")
SELECT r."id", p."key"
FROM "roles" r
JOIN "organizations" o ON o."id" = r."organization_id" AND o."is_platform_org" = true
CROSS JOIN "permissions" p
WHERE r."is_built_in" = true
  AND r."name" = 'Admin'
  AND p."key" = 'platform:legal-holds:manage'
ON CONFLICT DO NOTHING;

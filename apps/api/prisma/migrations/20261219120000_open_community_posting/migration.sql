◇ injected env (49) from .env.local // tip: ⌘ override existing { override: true }
-- CreateEnum
CREATE TYPE "LookCategory" AS ENUM ('OUTFIT', 'STYLING_IDEA', 'PRODUCT_FIND', 'REVIEW', 'TREND_TALK');

-- CreateEnum
CREATE TYPE "LookDiscoveryStatus" AS ENUM ('ELIGIBLE', 'HELD_NEW_ACCOUNT', 'HELD_REVIEW', 'SUPPRESSED');

-- AlterEnum
ALTER TYPE "ContentReportReason" ADD VALUE 'NOT_FASHION';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "posting_restricted_until" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "creator_looks" ADD COLUMN     "category" "LookCategory" NOT NULL DEFAULT 'OUTFIT',
ADD COLUMN     "discovery_held_at" TIMESTAMP(3),
ADD COLUMN     "discovery_status" "LookDiscoveryStatus" NOT NULL DEFAULT 'ELIGIBLE';

-- AlterTable
ALTER TABLE "image_processing_assets" ADD COLUMN     "perceptual_hash" BIGINT;

-- CreateIndex
CREATE INDEX "creator_looks_creator_id_created_at_idx" ON "creator_looks"("creator_id", "created_at");

-- CreateIndex
CREATE INDEX "creator_looks_discovery_status_created_at_idx" ON "creator_looks"("discovery_status", "created_at");

-- CreateIndex
CREATE INDEX "image_processing_assets_perceptual_hash_idx" ON "image_processing_assets"("perceptual_hash");


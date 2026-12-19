CREATE TYPE "BrandMemberTagAccess" AS ENUM ('APPROVAL_REQUIRED', 'SAME_AS_MUSES', 'MUSES_ONLY');

CREATE TYPE "TagAuthorKind" AS ENUM ('MEMBER', 'MUSE');

ALTER TABLE "brands" ADD COLUMN "member_tag_access" "BrandMemberTagAccess" NOT NULL DEFAULT 'APPROVAL_REQUIRED';

ALTER TABLE "creator_look_products" ADD COLUMN "tagged_as" "TagAuthorKind" NOT NULL DEFAULT 'MUSE';

CREATE INDEX "creator_look_products_tagged_as_review_status_submitted_at_idx" ON "creator_look_products"("tagged_as", "review_status", "submitted_at");

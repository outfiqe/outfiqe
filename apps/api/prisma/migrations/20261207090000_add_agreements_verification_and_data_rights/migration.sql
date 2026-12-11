CREATE TYPE "PolicyDocumentType" AS ENUM ('TERMS_OF_SERVICE', 'PRIVACY_POLICY', 'SELLER_AGREEMENT', 'CREATOR_TERMS', 'RETURNS_POLICY', 'SHIPPING_POLICY', 'COOKIE_POLICY', 'COMMUNITY_GUIDELINES');

CREATE TYPE "PolicyVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TYPE "PolicyAcceptanceSource" AS ENUM ('REGISTRATION', 'SOCIAL_SIGN_IN', 'INVITE', 'PROMPT', 'SETTINGS', 'BRAND_APPLICATION');

CREATE TYPE "BrandVerificationStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED');

CREATE TYPE "BrandBusinessType" AS ENUM ('SOLE_PROPRIETORSHIP', 'PARTNERSHIP', 'PRIVATE_LIMITED', 'PUBLIC_LIMITED', 'COOPERATIVE', 'OTHER');

CREATE TYPE "BrandVerificationDocumentKind" AS ENUM ('BUSINESS_REGISTRATION', 'TAX_REGISTRATION', 'REPRESENTATIVE_AUTHORITY', 'OTHER');

CREATE TYPE "AccountClosureSource" AS ENUM ('SELF_SERVICE', 'FACEBOOK_DATA_DELETION');

CREATE TYPE "AccountClosureStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');

ALTER TYPE "ContentReportTarget" ADD VALUE 'PRODUCT';

ALTER TYPE "ContentReportReason" ADD VALUE 'COUNTERFEIT';

ALTER TABLE "brand_applications" ADD COLUMN     "accepted_policies_at" TIMESTAMP(3),
ADD COLUMN     "accepted_policy_version_ids" UUID[] DEFAULT ARRAY[]::UUID[];

ALTER TABLE "products" ADD COLUMN     "care_instructions" TEXT,
ADD COLUMN     "country_of_origin" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "manufacturer_name" TEXT,
ADD COLUMN     "material" TEXT,
ADD COLUMN     "warranty_terms" TEXT;

CREATE TABLE "policy_versions" (
    "id" UUID NOT NULL,
    "document_type" "PolicyDocumentType" NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "change_summary" TEXT,
    "requires_reacceptance" BOOLEAN NOT NULL DEFAULT false,
    "status" "PolicyVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "effective_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "published_by_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policy_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "policy_acceptances" (
    "id" UUID NOT NULL,
    "policy_version_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "brand_id" UUID,
    "signatory_name" TEXT,
    "signatory_role" TEXT,
    "source" "PolicyAcceptanceSource" NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "policy_acceptances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "brand_verifications" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "status" "BrandVerificationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "legal_name" TEXT NOT NULL,
    "business_type" "BrandBusinessType" NOT NULL,
    "registration_number" TEXT NOT NULL,
    "registration_authority" TEXT NOT NULL,
    "pan_number" TEXT NOT NULL,
    "is_vat_registered" BOOLEAN NOT NULL DEFAULT false,
    "vat_number" TEXT,
    "registered_address" TEXT NOT NULL,
    "representative_name" TEXT NOT NULL,
    "representative_role" TEXT NOT NULL,
    "representative_phone" TEXT NOT NULL,
    "representative_email" TEXT NOT NULL,
    "complaint_contact" TEXT NOT NULL,
    "return_terms" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_id" UUID,
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_verifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "brand_verification_documents" (
    "id" UUID NOT NULL,
    "brand_verification_id" UUID NOT NULL,
    "kind" "BrandVerificationDocumentKind" NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "brand_verification_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "account_closure_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "source" "AccountClosureSource" NOT NULL,
    "reason" TEXT,
    "status" "AccountClosureStatus" NOT NULL DEFAULT 'PENDING',
    "confirmation_code" TEXT NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "resolution_note" TEXT,

    CONSTRAINT "account_closure_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "policy_versions_document_type_version_number_key" ON "policy_versions"("document_type", "version_number");

CREATE INDEX "policy_acceptances_user_id_accepted_at_idx" ON "policy_acceptances"("user_id", "accepted_at");

CREATE INDEX "policy_acceptances_brand_id_idx" ON "policy_acceptances"("brand_id");

CREATE INDEX "policy_acceptances_policy_version_id_idx" ON "policy_acceptances"("policy_version_id");

CREATE INDEX "policy_acceptances_accepted_at_idx" ON "policy_acceptances"("accepted_at");

CREATE UNIQUE INDEX "brand_verifications_brand_id_key" ON "brand_verifications"("brand_id");

CREATE INDEX "brand_verifications_status_submitted_at_idx" ON "brand_verifications"("status", "submitted_at");

CREATE INDEX "brand_verification_documents_brand_verification_id_removed__idx" ON "brand_verification_documents"("brand_verification_id", "removed_at");

CREATE UNIQUE INDEX "account_closure_requests_confirmation_code_key" ON "account_closure_requests"("confirmation_code");

CREATE INDEX "account_closure_requests_user_id_requested_at_idx" ON "account_closure_requests"("user_id", "requested_at");

CREATE INDEX "account_closure_requests_status_requested_at_idx" ON "account_closure_requests"("status", "requested_at");

ALTER TABLE "policy_acceptances" ADD CONSTRAINT "policy_acceptances_policy_version_id_fkey" FOREIGN KEY ("policy_version_id") REFERENCES "policy_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "policy_acceptances" ADD CONSTRAINT "policy_acceptances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "policy_acceptances" ADD CONSTRAINT "policy_acceptances_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "brand_verifications" ADD CONSTRAINT "brand_verifications_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "brand_verifications" ADD CONSTRAINT "brand_verifications_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "brand_verification_documents" ADD CONSTRAINT "brand_verification_documents_brand_verification_id_fkey" FOREIGN KEY ("brand_verification_id") REFERENCES "brand_verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "account_closure_requests" ADD CONSTRAINT "account_closure_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "account_closure_requests" ADD CONSTRAINT "account_closure_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "policy_versions_one_draft_per_type_key"
ON "policy_versions"("document_type")
WHERE "status" = 'DRAFT';

CREATE UNIQUE INDEX "policy_acceptances_version_user_key"
ON "policy_acceptances"("policy_version_id", "user_id")
WHERE "brand_id" IS NULL;

CREATE UNIQUE INDEX "policy_acceptances_version_brand_key"
ON "policy_acceptances"("policy_version_id", "brand_id")
WHERE "brand_id" IS NOT NULL;

CREATE UNIQUE INDEX "account_closure_requests_one_pending_per_user_key"
ON "account_closure_requests"("user_id")
WHERE "status" = 'PENDING';

ALTER TABLE "policy_versions"
ADD CONSTRAINT "policy_versions_published_has_dates"
CHECK ("status" = 'DRAFT' OR ("effective_at" IS NOT NULL AND "published_at" IS NOT NULL));

ALTER TABLE "policy_acceptances"
ADD CONSTRAINT "policy_acceptances_brand_signatory_present"
CHECK ("brand_id" IS NULL OR ("signatory_name" IS NOT NULL AND "signatory_role" IS NOT NULL));

CREATE FUNCTION "reject_published_policy_version_change"() RETURNS TRIGGER AS $$
BEGIN
  IF OLD."status" = 'PUBLISHED' THEN
    RAISE EXCEPTION 'published policy versions cannot be changed or deleted';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "policy_versions_published_are_immutable"
BEFORE UPDATE OR DELETE ON "policy_versions"
FOR EACH ROW EXECUTE FUNCTION "reject_published_policy_version_change"();

CREATE FUNCTION "reject_policy_acceptance_change"() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'policy acceptances cannot be changed or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "policy_acceptances_are_immutable"
BEFORE UPDATE OR DELETE ON "policy_acceptances"
FOR EACH ROW EXECUTE FUNCTION "reject_policy_acceptance_change"();

INSERT INTO "permissions" ("key", "label", "group") VALUES
  ('platform:compliance:read', 'View agreements, brand verification and account closure requests', 'Compliance'),
  ('platform:compliance:manage', 'Publish agreements, review brand verification and handle account closure requests', 'Compliance')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_key")
SELECT r."id", p."key"
FROM "roles" r
JOIN "organizations" o ON o."id" = r."organization_id" AND o."is_platform_org" = true
CROSS JOIN "permissions" p
WHERE r."is_built_in" = true
  AND r."name" = 'Admin'
  AND p."key" IN ('platform:compliance:read', 'platform:compliance:manage')
ON CONFLICT DO NOTHING;

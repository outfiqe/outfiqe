CREATE TYPE "MuseApplicationMethod" AS ENUM ('SOCIAL_PROFILE', 'OUTFIT_PHOTOS');

CREATE TYPE "MuseApplicationStatus" AS ENUM ('PENDING_REVIEW', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

CREATE TYPE "MuseSocialPlatform" AS ENUM ('INSTAGRAM', 'FACEBOOK', 'YOUTUBE', 'TIKTOK', 'OTHER');

CREATE TABLE "muse_applications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "method" "MuseApplicationMethod" NOT NULL,
    "status" "MuseApplicationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "social_platform" "MuseSocialPlatform",
    "social_handle" TEXT,
    "social_profile_url" TEXT,
    "introduction" TEXT NOT NULL,
    "why_muse" TEXT NOT NULL,
    "style_interests" TEXT[],
    "content_experience" TEXT,
    "preferred_channel" TEXT,
    "terms_version" TEXT NOT NULL,
    "terms_accepted_at" TIMESTAMP(3) NOT NULL,
    "consent_accuracy_at" TIMESTAMP(3) NOT NULL,
    "consent_content_rights_at" TIMESTAMP(3) NOT NULL,
    "consent_review_processing_at" TIMESTAMP(3) NOT NULL,
    "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "marketing_opt_in_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3) NOT NULL,
    "decided_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "decision_reason" TEXT,
    "more_info_request" TEXT,
    "reapply_allowed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "muse_applications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "muse_application_images" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "image_asset_id" UUID,
    "url" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "muse_application_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "muse_application_events" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "actor_id" UUID,
    "from_status" "MuseApplicationStatus",
    "to_status" "MuseApplicationStatus" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "muse_application_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "muse_application_notes" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "muse_application_notes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "muse_applications_user_id_created_at_idx" ON "muse_applications"("user_id", "created_at" DESC);

CREATE INDEX "muse_applications_status_submitted_at_idx" ON "muse_applications"("status", "submitted_at");

CREATE UNIQUE INDEX "muse_application_images_application_id_image_asset_id_key" ON "muse_application_images"("application_id", "image_asset_id");

CREATE INDEX "muse_application_images_checksum_idx" ON "muse_application_images"("checksum");

CREATE INDEX "muse_application_events_application_id_created_at_idx" ON "muse_application_events"("application_id", "created_at");

CREATE INDEX "muse_application_notes_application_id_created_at_idx" ON "muse_application_notes"("application_id", "created_at");

CREATE UNIQUE INDEX "muse_applications_user_id_active_key" ON "muse_applications"("user_id") WHERE "status" IN ('PENDING_REVIEW', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED');

CREATE UNIQUE INDEX "muse_applications_social_profile_live_key" ON "muse_applications"("social_platform", "social_handle") WHERE "social_handle" IS NOT NULL AND "status" NOT IN ('REJECTED', 'WITHDRAWN');

ALTER TABLE "muse_applications" ADD CONSTRAINT "muse_applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "muse_applications" ADD CONSTRAINT "muse_applications_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "muse_application_images" ADD CONSTRAINT "muse_application_images_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "muse_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "muse_application_images" ADD CONSTRAINT "muse_application_images_image_asset_id_fkey" FOREIGN KEY ("image_asset_id") REFERENCES "image_processing_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "muse_application_events" ADD CONSTRAINT "muse_application_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "muse_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "muse_application_events" ADD CONSTRAINT "muse_application_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "muse_application_notes" ADD CONSTRAINT "muse_application_notes_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "muse_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "muse_application_notes" ADD CONSTRAINT "muse_application_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "users" SET "creator_status" = 'NONE' WHERE "creator_status" = 'PENDING';

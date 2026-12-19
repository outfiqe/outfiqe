ALTER TABLE "muse_applications" ADD COLUMN     "eligibility_snapshot" JSONB;

CREATE TABLE "muse_application_invites" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "invited_by_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "muse_application_invites_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "muse_application_invites_user_id_created_at_idx" ON "muse_application_invites"("user_id", "created_at" DESC);

CREATE INDEX "muse_application_invites_created_at_id_idx" ON "muse_application_invites"("created_at" DESC, "id" DESC);

CREATE UNIQUE INDEX "muse_application_invites_user_id_active_key" ON "muse_application_invites"("user_id") WHERE "used_at" IS NULL AND "revoked_at" IS NULL;

CREATE INDEX "creator_look_views_creator_look_id_created_at_idx" ON "creator_look_views"("creator_look_id", "created_at");

ALTER TABLE "muse_application_invites" ADD CONSTRAINT "muse_application_invites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "muse_application_invites" ADD CONSTRAINT "muse_application_invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

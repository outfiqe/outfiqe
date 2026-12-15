-- CreateEnum
CREATE TYPE "ModerationDecision" AS ENUM ('REMOVE_CONTENT', 'DISMISS');

-- CreateEnum
CREATE TYPE "ModerationDecidedBy" AS ENUM ('MODERATOR', 'SYSTEM', 'UNKNOWN');

-- CreateTable
CREATE TABLE "moderation_records" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "target_type" "ContentReportTarget" NOT NULL,
    "target_id" UUID NOT NULL,
    "report_reason" "ContentReportReason" NOT NULL,
    "report_note" TEXT,
    "reported_at" TIMESTAMP(3) NOT NULL,
    "decision" "ModerationDecision" NOT NULL,
    "decision_note" TEXT,
    "decided_at" TIMESTAMP(3) NOT NULL,
    "decided_by" "ModerationDecidedBy" NOT NULL,
    "decided_by_id" UUID,
    "target_existed" BOOLEAN,
    "is_backfilled" BOOLEAN NOT NULL DEFAULT false,
    "purge_after" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "moderation_records_report_id_key" ON "moderation_records"("report_id");

-- CreateIndex
CREATE INDEX "moderation_records_target_type_target_id_idx" ON "moderation_records"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "moderation_records_decided_at_idx" ON "moderation_records"("decided_at");

-- Immutability
CREATE FUNCTION reject_moderation_record_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'moderation_records rows are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER moderation_records_reject_update
BEFORE UPDATE ON "moderation_records"
FOR EACH ROW EXECUTE FUNCTION reject_moderation_record_update();

CREATE FUNCTION reject_moderation_record_delete_before_purge() RETURNS trigger AS $$
BEGIN
  IF OLD."purge_after" IS NOT NULL AND OLD."purge_after" <= now() THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'moderation_records rows can only be deleted after their purge_after date';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER moderation_records_reject_early_delete
BEFORE DELETE ON "moderation_records"
FOR EACH ROW EXECUTE FUNCTION reject_moderation_record_delete_before_purge();

-- Backfill
INSERT INTO "moderation_records" (
  "id", "report_id", "target_type", "target_id", "report_reason", "report_note", "reported_at",
  "decision", "decision_note", "decided_at", "decided_by", "decided_by_id",
  "target_existed", "is_backfilled", "purge_after"
)
SELECT
  gen_random_uuid(),
  r."id",
  r."target_type",
  r."target_id",
  r."reason",
  r."note",
  r."created_at",
  CASE r."status"
    WHEN 'ACTIONED' THEN 'REMOVE_CONTENT'::"ModerationDecision"
    ELSE 'DISMISS'::"ModerationDecision"
  END,
  r."resolution_note",
  COALESCE(r."resolved_at", r."created_at"),
  CASE
    WHEN r."resolved_by_id" IS NOT NULL THEN 'MODERATOR'::"ModerationDecidedBy"
    ELSE 'UNKNOWN'::"ModerationDecidedBy"
  END,
  r."resolved_by_id",
  NULL,
  true,
  NULL
FROM "content_reports" r
WHERE r."status" IN ('ACTIONED', 'DISMISSED')
ON CONFLICT ("report_id") DO NOTHING;

-- Permission
INSERT INTO "permissions" ("key", "label", "group") VALUES
  ('platform:moderation-records:read', 'View the permanent record of moderation decisions', 'Moderation')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_key")
SELECT r."id", p."key"
FROM "roles" r
JOIN "organizations" o ON o."id" = r."organization_id" AND o."is_platform_org" = true
CROSS JOIN "permissions" p
WHERE r."is_built_in" = true
  AND r."name" = 'Admin'
  AND p."key" = 'platform:moderation-records:read'
ON CONFLICT DO NOTHING;

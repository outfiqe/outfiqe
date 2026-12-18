-- CreateEnum
CREATE TYPE "BrandActivityAction" AS ENUM ('PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_PRICE_CHANGED', 'PRODUCT_DELETED', 'PRODUCT_SIZE_CHART_CHANGED', 'DISCOUNT_SET', 'DISCOUNT_UPDATED', 'DISCOUNT_REMOVED', 'STOCK_ADJUSTED', 'SIZE_STANDARD_CREATED', 'SIZE_STANDARD_UPDATED', 'SIZE_STANDARD_ARCHIVED', 'ORDER_ADVANCED', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_ITEMS_REPORTED_UNAVAILABLE', 'ORDER_MARKED_READY_FOR_PICKUP', 'RETURN_CONFIRMED', 'PICKUP_LOCATION_CREATED', 'PICKUP_LOCATION_UPDATED', 'PICKUP_LOCATION_MADE_DEFAULT', 'PICKUP_LOCATION_REMOVED', 'TAG_APPROVED', 'TAG_REJECTED', 'OUTFIT_OFFER_ACCEPTED', 'OUTFIT_OFFER_DECLINED', 'STAFF_INVITED', 'STAFF_INVITE_REVOKED', 'STAFF_REMOVED', 'STAFF_ROLE_CHANGED', 'ROLE_CREATED', 'ROLE_UPDATED', 'ROLE_DELETED', 'BANK_ACCOUNT_ADDED', 'BANK_ACCOUNT_MADE_DEFAULT', 'WITHDRAWAL_REQUESTED', 'BRAND_PROFILE_UPDATED', 'DATA_EXPORTED', 'PERMISSION_DENIED');

-- CreateEnum
CREATE TYPE "BrandActivityOutcome" AS ENUM ('SUCCESS', 'DENIED');

-- CreateTable
CREATE TABLE "brand_activity_logs" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_brand_role" "BrandRole" NOT NULL,
    "action" "BrandActivityAction" NOT NULL,
    "outcome" "BrandActivityOutcome" NOT NULL DEFAULT 'SUCCESS',
    "attempted_permission" TEXT,
    "target_type" TEXT NOT NULL,
    "target_id" UUID,
    "changes" JSONB NOT NULL DEFAULT '{}',
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "brand_activity_logs_brand_id_created_at_id_idx" ON "brand_activity_logs"("brand_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "brand_activity_logs_brand_id_actor_user_id_created_at_idx" ON "brand_activity_logs"("brand_id", "actor_user_id", "created_at");

-- CreateIndex
CREATE INDEX "brand_activity_logs_brand_id_action_created_at_idx" ON "brand_activity_logs"("brand_id", "action", "created_at");

-- CreateIndex
CREATE INDEX "brand_activity_logs_created_at_idx" ON "brand_activity_logs"("created_at");

-- AddForeignKey
ALTER TABLE "brand_activity_logs" ADD CONSTRAINT "brand_activity_logs_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_activity_logs" ADD CONSTRAINT "brand_activity_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Append-only
CREATE FUNCTION reject_brand_activity_log_update() RETURNS trigger AS $$
BEGIN
  IF OLD."actor_user_id" IS NOT NULL
    AND NEW."actor_user_id" IS NULL
    AND (NEW."id", NEW."brand_id", NEW."actor_brand_role", NEW."action", NEW."outcome",
         NEW."attempted_permission", NEW."target_type", NEW."target_id", NEW."changes",
         NEW."ip_address", NEW."created_at")
      IS NOT DISTINCT FROM
        (OLD."id", OLD."brand_id", OLD."actor_brand_role", OLD."action", OLD."outcome",
         OLD."attempted_permission", OLD."target_type", OLD."target_id", OLD."changes",
         OLD."ip_address", OLD."created_at")
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'brand_activity_logs rows are append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER brand_activity_logs_reject_update
BEFORE UPDATE ON "brand_activity_logs"
FOR EACH ROW EXECUTE FUNCTION reject_brand_activity_log_update();

CREATE FUNCTION reject_brand_activity_log_delete_before_retention() RETURNS trigger AS $$
BEGIN
  IF OLD."created_at" < now() - interval '730 days' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'brand_activity_logs rows can only be deleted after the 730-day retention period';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER brand_activity_logs_reject_early_delete
BEFORE DELETE ON "brand_activity_logs"
FOR EACH ROW EXECUTE FUNCTION reject_brand_activity_log_delete_before_retention();

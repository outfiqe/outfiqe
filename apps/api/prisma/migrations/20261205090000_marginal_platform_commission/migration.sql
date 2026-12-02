ALTER TABLE "platform_commission_rules" ADD COLUMN "minimum_fee_per_unit" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "platform_commission_rules" ADD CONSTRAINT "platform_commission_rules_minimum_fee_per_unit_check" CHECK ("minimum_fee_per_unit" >= 0);

UPDATE "platform_commission_rules" SET "is_active" = false, "updated_at" = CURRENT_TIMESTAMP WHERE "is_active" = true;

WITH marginal_rule AS (
  INSERT INTO "platform_commission_rules" ("id", "is_active", "minimum_fee_per_unit", "updated_by_id", "created_at", "updated_at")
  VALUES (gen_random_uuid(), true, 30, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING "id"
)
INSERT INTO "platform_commission_tiers" (
  "id", "rule_id", "min_price", "max_price", "fee_type",
  "flat_amount", "rate_percent_basis_points", "sort_order"
)
SELECT
  gen_random_uuid(),
  marginal_rule."id",
  band."min_price",
  band."max_price",
  'PERCENT'::"PlatformFeeType",
  NULL,
  band."rate_percent_basis_points",
  band."sort_order"
FROM marginal_rule
CROSS JOIN (VALUES
  (0, 2000, 500, 0),
  (2000, 3000, 400, 1),
  (3000, 5000, 350, 2),
  (5000, NULL::integer, 300, 3)
) AS band ("min_price", "max_price", "rate_percent_basis_points", "sort_order");

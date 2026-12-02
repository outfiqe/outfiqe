-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "gateway_fee_rate_basis_points" INTEGER;

-- AlterTable
ALTER TABLE "delivery_partners" ADD COLUMN     "standard_parcel_fee" INTEGER;

-- AlterTable
ALTER TABLE "shipment_partner_bookings" ADD COLUMN     "standard_parcel_fee" INTEGER;

-- AlterTable
ALTER TABLE "order_refund_lines" ADD COLUMN     "covered_by_outfiqe" BOOLEAN NOT NULL DEFAULT false;

-- AddCheck
ALTER TABLE "orders" ADD CONSTRAINT "orders_gateway_fee_rate_basis_points_check" CHECK ("gateway_fee_rate_basis_points" IS NULL OR "gateway_fee_rate_basis_points" >= 0);
ALTER TABLE "delivery_partners" ADD CONSTRAINT "delivery_partners_standard_parcel_fee_check" CHECK ("standard_parcel_fee" IS NULL OR "standard_parcel_fee" >= 0);
ALTER TABLE "shipment_partner_bookings" ADD CONSTRAINT "shipment_partner_bookings_standard_parcel_fee_check" CHECK ("standard_parcel_fee" IS NULL OR "standard_parcel_fee" >= 0);

-- Backfill
UPDATE "orders" AS o
SET "gateway_fee_rate_basis_points" = r."rate_percent_basis_points"
FROM "gateway_fee_rates" AS r
WHERE r."is_active" = true
  AND r."payment_method" = o."payment_method"
  AND o."payment_method" <> 'COD';

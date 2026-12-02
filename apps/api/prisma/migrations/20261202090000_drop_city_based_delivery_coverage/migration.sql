DROP TABLE "hub_pickup_zones";

DROP TABLE "delivery_partner_zones";

DROP TABLE "delivery_zone_cities";

DROP INDEX IF EXISTS "brand_pickup_locations_city_normalized_idx";

ALTER TABLE "brand_pickup_locations" DROP COLUMN "city_normalized";

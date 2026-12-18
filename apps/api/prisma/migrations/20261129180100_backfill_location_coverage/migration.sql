INSERT INTO "hub_pickup_coverage" ("id", "hub_id", "location_id", "is_excluded")
SELECT gen_random_uuid(), pickup_zone."hub_id", zone_location."location_id", false
FROM "hub_pickup_zones" AS pickup_zone
JOIN "delivery_zone_locations" AS zone_location
  ON zone_location."zone_id" = pickup_zone."delivery_zone_id"
ON CONFLICT DO NOTHING;

INSERT INTO "delivery_partner_coverage" ("id", "partner_id", "hub_id", "location_id", "is_excluded", "priority")
SELECT gen_random_uuid(), partner_zone."partner_id", partner_zone."hub_id", zone_location."location_id", false, partner_zone."priority"
FROM "delivery_partner_zones" AS partner_zone
JOIN "delivery_zone_locations" AS zone_location
  ON zone_location."zone_id" = partner_zone."delivery_zone_id"
WHERE partner_zone."is_active" = true
ON CONFLICT DO NOTHING;

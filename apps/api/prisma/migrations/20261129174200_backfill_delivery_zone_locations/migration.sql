INSERT INTO "delivery_zone_locations" ("id", "zone_id", "location_id")
SELECT gen_random_uuid(), zone_city."zone_id", municipality."id"
FROM "delivery_zone_cities" AS zone_city
JOIN "locations" AS municipality
  ON municipality."country_code" = zone_city."country_code"
 AND municipality."level" = 'MUNICIPALITY'
 AND municipality."is_active" = true
 AND municipality."name_normalized" = zone_city."city_normalized"
WHERE (
  SELECT COUNT(*)
  FROM "locations" AS same_name_municipality
  WHERE same_name_municipality."country_code" = zone_city."country_code"
    AND same_name_municipality."level" = 'MUNICIPALITY'
    AND same_name_municipality."is_active" = true
    AND same_name_municipality."name_normalized" = zone_city."city_normalized"
) = 1
ON CONFLICT DO NOTHING;

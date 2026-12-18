UPDATE "carts" AS t
SET "location_id" = unique_municipality."id"
FROM (
  SELECT "country_code", "name_normalized", (ARRAY_AGG("id"))[1] AS "id"
  FROM "locations"
  WHERE "level" = 'MUNICIPALITY' AND "is_active" = true
  GROUP BY "country_code", "name_normalized"
  HAVING COUNT(*) = 1
) AS unique_municipality
WHERE t."location_id" IS NULL
  AND t."city" IS NOT NULL
  AND unique_municipality."name_normalized" = lower(btrim(t."city"))
  AND unique_municipality."country_code" = 'NP';

UPDATE "saved_addresses" AS t
SET "location_id" = unique_municipality."id"
FROM (
  SELECT "country_code", "name_normalized", (ARRAY_AGG("id"))[1] AS "id"
  FROM "locations"
  WHERE "level" = 'MUNICIPALITY' AND "is_active" = true
  GROUP BY "country_code", "name_normalized"
  HAVING COUNT(*) = 1
) AS unique_municipality
WHERE t."location_id" IS NULL
  AND t."city" IS NOT NULL
  AND unique_municipality."name_normalized" = lower(btrim(t."city"))
  AND unique_municipality."country_code" = 'NP';

UPDATE "brand_applications" AS t
SET "location_id" = unique_municipality."id"
FROM (
  SELECT "country_code", "name_normalized", (ARRAY_AGG("id"))[1] AS "id"
  FROM "locations"
  WHERE "level" = 'MUNICIPALITY' AND "is_active" = true
  GROUP BY "country_code", "name_normalized"
  HAVING COUNT(*) = 1
) AS unique_municipality
WHERE t."location_id" IS NULL
  AND t."city" IS NOT NULL
  AND unique_municipality."name_normalized" = lower(btrim(t."city"))
  AND unique_municipality."country_code" = 'NP';

UPDATE "brand_pickup_locations" AS t
SET "location_id" = unique_municipality."id"
FROM (
  SELECT "country_code", "name_normalized", (ARRAY_AGG("id"))[1] AS "id"
  FROM "locations"
  WHERE "level" = 'MUNICIPALITY' AND "is_active" = true
  GROUP BY "country_code", "name_normalized"
  HAVING COUNT(*) = 1
) AS unique_municipality
WHERE t."location_id" IS NULL
  AND t."city" IS NOT NULL
  AND unique_municipality."name_normalized" = lower(btrim(t."city"))
  AND unique_municipality."country_code" = t."country_code";

UPDATE "orders" AS t
SET "location_id" = unique_municipality."id"
FROM (
  SELECT "country_code", "name_normalized", (ARRAY_AGG("id"))[1] AS "id"
  FROM "locations"
  WHERE "level" = 'MUNICIPALITY' AND "is_active" = true
  GROUP BY "country_code", "name_normalized"
  HAVING COUNT(*) = 1
) AS unique_municipality
WHERE t."location_id" IS NULL
  AND t."city" IS NOT NULL
  AND unique_municipality."name_normalized" = lower(btrim(t."city"))
  AND unique_municipality."country_code" = t."country_code";

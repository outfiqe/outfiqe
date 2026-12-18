CREATE OR REPLACE FUNCTION "require_staff_or_brand_owner_for_organization_membership"() RETURNS TRIGGER AS $$
DECLARE
  account_role "UserRole";
  workspace_brand_id UUID;
BEGIN
  SELECT "role" INTO account_role FROM "users" WHERE "id" = NEW."user_id" FOR SHARE;
  SELECT "linked_brand_id" INTO workspace_brand_id FROM "organizations" WHERE "id" = NEW."organization_id" FOR SHARE;

  IF workspace_brand_id IS NULL THEN
    IF account_role IS NULL OR account_role NOT IN ('ADMIN', 'TENANT_STAFF', 'BRAND_OWNER') THEN
      RAISE EXCEPTION 'only a staff or brand owner account can belong to an organization';
    END IF;
    RETURN NEW;
  END IF;

  IF account_role IS NULL OR account_role NOT IN ('ADMIN', 'CUSTOMER', 'BRAND_OWNER') THEN
    RAISE EXCEPTION 'this account type cannot belong to a brand workspace';
  END IF;

  IF account_role = 'BRAND_OWNER' THEN
    PERFORM 1 FROM "brand_memberships"
    WHERE "user_id" = NEW."user_id" AND "brand_id" = workspace_brand_id AND "role" = 'OWNER'
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'a brand owner can only belong to the workspace of the brand they own';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

INSERT INTO "permissions" ("key", "label", "group") VALUES
  ('overview:view', 'View the brand overview', 'Brand workspace'),
  ('products:view', 'View products', 'Brand workspace'),
  ('products:edit', 'Create and edit products', 'Brand workspace'),
  ('prices:manage', 'Change prices and discounts', 'Brand workspace'),
  ('stock:manage', 'Adjust stock', 'Brand workspace'),
  ('orders:view', 'View orders', 'Brand workspace'),
  ('orders:handle', 'Handle orders', 'Brand workspace'),
  ('returns:handle', 'Handle returns', 'Brand workspace'),
  ('pickup_locations:manage', 'Manage pickup locations', 'Brand workspace'),
  ('tag_reviews:manage', 'Review creator tags', 'Brand workspace'),
  ('outfit_offers:manage', 'Manage outfit offers', 'Brand workspace'),
  ('earnings:view', 'View earnings', 'Brand workspace'),
  ('activity_log:view', 'View the activity log', 'Brand workspace')
ON CONFLICT ("key") DO NOTHING;

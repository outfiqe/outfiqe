CREATE FUNCTION "require_brand_owner_for_brand_membership"() RETURNS TRIGGER AS $$
DECLARE
  account_role "UserRole";
BEGIN
  SELECT "role" INTO account_role FROM "users" WHERE "id" = NEW."user_id" FOR SHARE;
  IF account_role IS DISTINCT FROM 'BRAND_OWNER' THEN
    RAISE EXCEPTION 'only a brand owner account can belong to a brand';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "brand_memberships_require_brand_owner_account"
BEFORE INSERT OR UPDATE OF "user_id" ON "brand_memberships"
FOR EACH ROW EXECUTE FUNCTION "require_brand_owner_for_brand_membership"();

CREATE FUNCTION "reject_role_change_for_account_with_memberships"() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "brand_memberships" WHERE "user_id" = NEW."id")
    OR EXISTS (SELECT 1 FROM "memberships" WHERE "user_id" = NEW."id") THEN
    RAISE EXCEPTION 'an account that belongs to a brand or an organization cannot change role';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "users_role_is_fixed_once_account_has_memberships"
BEFORE UPDATE OF "role" ON "users"
FOR EACH ROW WHEN (OLD."role" IS DISTINCT FROM NEW."role")
EXECUTE FUNCTION "reject_role_change_for_account_with_memberships"();

CREATE FUNCTION "require_staff_or_brand_owner_for_organization_membership"() RETURNS TRIGGER AS $$
DECLARE
  account_role "UserRole";
BEGIN
  SELECT "role" INTO account_role FROM "users" WHERE "id" = NEW."user_id" FOR SHARE;
  IF account_role IS NULL OR account_role NOT IN ('ADMIN', 'TENANT_STAFF', 'BRAND_OWNER') THEN
    RAISE EXCEPTION 'only a staff or brand owner account can belong to an organization';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "memberships_require_staff_or_brand_owner_account"
BEFORE INSERT OR UPDATE OF "user_id" ON "memberships"
FOR EACH ROW EXECUTE FUNCTION "require_staff_or_brand_owner_for_organization_membership"();

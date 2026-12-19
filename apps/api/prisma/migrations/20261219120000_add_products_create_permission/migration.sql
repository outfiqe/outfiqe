INSERT INTO "permissions" ("key", "label", "group") VALUES
  ('products:create', 'Create products', 'Brand workspace')
ON CONFLICT ("key") DO NOTHING;

UPDATE "permissions" SET "label" = 'Edit products' WHERE "key" = 'products:edit';

INSERT INTO "role_permissions" ("role_id", "permission_key")
SELECT "role_id", 'products:create'
FROM "role_permissions"
WHERE "permission_key" = 'products:edit'
ON CONFLICT DO NOTHING;

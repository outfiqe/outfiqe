CREATE TYPE "HeroTitleTone" AS ENUM ('LIGHT', 'DARK_FIRST_LINE');

ALTER TABLE "hero_slides"
  ADD COLUMN "focus_x" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "focus_y" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "phone_image_url" TEXT,
  ADD COLUMN "phone_image_asset_id" UUID,
  ADD COLUMN "title_tone" "HeroTitleTone" NOT NULL DEFAULT 'LIGHT',
  ADD COLUMN "is_sponsored" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "hero_slides"
  ADD CONSTRAINT "hero_slides_focus_x_check" CHECK ("focus_x" BETWEEN 0 AND 100),
  ADD CONSTRAINT "hero_slides_focus_y_check" CHECK ("focus_y" BETWEEN 0 AND 100);

CREATE INDEX "hero_slides_phone_image_asset_id_idx" ON "hero_slides"("phone_image_asset_id");

ALTER TABLE "hero_slides"
  ADD CONSTRAINT "hero_slides_phone_image_asset_id_fkey"
  FOREIGN KEY ("phone_image_asset_id") REFERENCES "image_processing_assets"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "hero_slide_products" (
  "hero_slide_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "hero_slide_products_pkey" PRIMARY KEY ("hero_slide_id", "product_id")
);

CREATE INDEX "hero_slide_products_product_id_idx" ON "hero_slide_products"("product_id");

ALTER TABLE "hero_slide_products"
  ADD CONSTRAINT "hero_slide_products_hero_slide_id_fkey"
  FOREIGN KEY ("hero_slide_id") REFERENCES "hero_slides"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hero_slide_products"
  ADD CONSTRAINT "hero_slide_products_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

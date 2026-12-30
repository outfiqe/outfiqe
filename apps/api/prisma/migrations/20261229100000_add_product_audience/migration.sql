CREATE TYPE "ProductAudience" AS ENUM ('WOMEN', 'MEN', 'UNISEX');

ALTER TABLE "products" ADD COLUMN "audience" "ProductAudience";

CREATE INDEX "products_audience_idx" ON "products"("audience");

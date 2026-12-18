-- AlterTable
ALTER TABLE "carts" ADD COLUMN "location_id" UUID;

-- AlterTable
ALTER TABLE "saved_addresses" ADD COLUMN "location_id" UUID;

-- AlterTable
ALTER TABLE "brand_pickup_locations" ADD COLUMN "location_id" UUID;

-- AlterTable
ALTER TABLE "brand_applications" ADD COLUMN "location_id" UUID;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "location_id" UUID;

-- CreateIndex
CREATE INDEX "carts_location_id_idx" ON "carts"("location_id");

-- CreateIndex
CREATE INDEX "saved_addresses_location_id_idx" ON "saved_addresses"("location_id");

-- CreateIndex
CREATE INDEX "brand_pickup_locations_location_id_idx" ON "brand_pickup_locations"("location_id");

-- CreateIndex
CREATE INDEX "brand_applications_location_id_idx" ON "brand_applications"("location_id");

-- CreateIndex
CREATE INDEX "orders_location_id_idx" ON "orders"("location_id");

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_addresses" ADD CONSTRAINT "saved_addresses_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_pickup_locations" ADD CONSTRAINT "brand_pickup_locations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_applications" ADD CONSTRAINT "brand_applications_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "delivery_zone_locations" (
    "id" UUID NOT NULL,
    "zone_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_zone_locations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_zone_locations_zone_id_idx" ON "delivery_zone_locations"("zone_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zone_locations_location_id_key" ON "delivery_zone_locations"("location_id");

-- AddForeignKey
ALTER TABLE "delivery_zone_locations" ADD CONSTRAINT "delivery_zone_locations_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "delivery_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zone_locations" ADD CONSTRAINT "delivery_zone_locations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

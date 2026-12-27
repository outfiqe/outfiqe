ALTER TABLE "hubs" ADD COLUMN "shelf_spot_count" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "hub_shelf_spots" (
    "id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "spot_number" INTEGER NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hub_shelf_spots_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "hub_shelf_spots_order_id_idx" ON "hub_shelf_spots"("order_id");

CREATE UNIQUE INDEX "hub_shelf_spots_hub_id_spot_number_key" ON "hub_shelf_spots"("hub_id", "spot_number");

CREATE UNIQUE INDEX "hub_shelf_spots_hub_id_order_id_key" ON "hub_shelf_spots"("hub_id", "order_id");

ALTER TABLE "hub_shelf_spots" ADD CONSTRAINT "hub_shelf_spots_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hub_shelf_spots" ADD CONSTRAINT "hub_shelf_spots_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

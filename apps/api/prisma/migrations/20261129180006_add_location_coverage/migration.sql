-- CreateTable
CREATE TABLE "hub_pickup_coverage" (
    "id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "is_excluded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hub_pickup_coverage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_partner_coverage" (
    "id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "is_excluded" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_partner_coverage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hub_pickup_coverage_location_id_idx" ON "hub_pickup_coverage"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "hub_pickup_coverage_hub_id_location_id_key" ON "hub_pickup_coverage"("hub_id", "location_id");

-- CreateIndex
CREATE INDEX "delivery_partner_coverage_hub_id_location_id_idx" ON "delivery_partner_coverage"("hub_id", "location_id");

-- CreateIndex
CREATE INDEX "delivery_partner_coverage_location_id_idx" ON "delivery_partner_coverage"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_partner_coverage_partner_id_hub_id_location_id_key" ON "delivery_partner_coverage"("partner_id", "hub_id", "location_id");

-- AddForeignKey
ALTER TABLE "hub_pickup_coverage" ADD CONSTRAINT "hub_pickup_coverage_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_pickup_coverage" ADD CONSTRAINT "hub_pickup_coverage_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_partner_coverage" ADD CONSTRAINT "delivery_partner_coverage_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_partner_coverage" ADD CONSTRAINT "delivery_partner_coverage_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_partner_coverage" ADD CONSTRAINT "delivery_partner_coverage_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

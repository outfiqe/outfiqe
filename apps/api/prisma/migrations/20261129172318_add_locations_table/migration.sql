-- CreateEnum
CREATE TYPE "LocationLevel" AS ENUM ('PROVINCE', 'DISTRICT', 'MUNICIPALITY', 'AREA');

-- CreateEnum
CREATE TYPE "LocalLevelCategory" AS ENUM ('METROPOLITAN_CITY', 'SUB_METROPOLITAN_CITY', 'MUNICIPALITY', 'RURAL_MUNICIPALITY');

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "level" "LocationLevel" NOT NULL,
    "parent_id" UUID,
    "name" TEXT NOT NULL,
    "short_name" TEXT NOT NULL,
    "name_ne" TEXT,
    "name_normalized" TEXT NOT NULL,
    "source_code" TEXT,
    "category" "LocalLevelCategory",
    "ancestor_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "locations_country_code_level_idx" ON "locations"("country_code", "level");

-- CreateIndex
CREATE INDEX "locations_parent_id_idx" ON "locations"("parent_id");

-- CreateIndex
CREATE INDEX "locations_name_normalized_trgm_idx" ON "locations" USING GIN ("name_normalized" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "locations_ancestor_ids_idx" ON "locations" USING GIN ("ancestor_ids");

-- CreateIndex
CREATE UNIQUE INDEX "locations_country_code_source_code_key" ON "locations"("country_code", "source_code");

-- CreateIndex
CREATE UNIQUE INDEX "locations_parent_id_name_normalized_key" ON "locations"("parent_id", "name_normalized");

-- AddForeignKey
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

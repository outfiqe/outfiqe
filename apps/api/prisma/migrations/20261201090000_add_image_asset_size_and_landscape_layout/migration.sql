-- AlterEnum
ALTER TYPE "PostLayout" ADD VALUE 'LANDSCAPE';

-- AlterTable
ALTER TABLE "image_processing_assets" ADD COLUMN     "height" INTEGER,
ADD COLUMN     "source_url" TEXT,
ADD COLUMN     "width" INTEGER;

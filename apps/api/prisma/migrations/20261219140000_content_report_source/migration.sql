-- CreateEnum
CREATE TYPE "ContentReportSource" AS ENUM ('USER', 'SYSTEM_DUPLICATE_IMAGE');

-- AlterTable
ALTER TABLE "content_reports" ADD COLUMN     "source" "ContentReportSource" NOT NULL DEFAULT 'USER';

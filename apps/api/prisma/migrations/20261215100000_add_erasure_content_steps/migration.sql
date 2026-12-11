ALTER TYPE "AccountErasureStepName" ADD VALUE 'CONTENT_POSTS';
ALTER TYPE "AccountErasureStepName" ADD VALUE 'CONTENT_COMMENTS';
ALTER TYPE "AccountErasureStepName" ADD VALUE 'CONTENT_REVIEWS';
ALTER TYPE "AccountErasureStepName" ADD VALUE 'CONTENT_BUILDS';

ALTER TABLE "creator_looks" ADD COLUMN "erased_at" TIMESTAMP(3);

ALTER TABLE "creator_look_comments" ADD COLUMN "erased_at" TIMESTAMP(3);

ALTER TABLE "outfits" ADD COLUMN "erased_at" TIMESTAMP(3);

ALTER TABLE "outfit_comments" ADD COLUMN "erased_at" TIMESTAMP(3);

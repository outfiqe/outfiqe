import { createFileRoute } from "@tanstack/react-router";

import { BrandTagReviewsPage } from "@/features/brand-tag-reviews/components/BrandTagReviewsPage";

export const Route = createFileRoute("/_authenticated/brand/tag-reviews")({
  component: BrandTagReviewsPage,
});

import { createFileRoute } from "@tanstack/react-router";

import { BrandOutfitOffersPage } from "@/features/brand-outfit-offers/components/BrandOutfitOffersPage";

export const Route = createFileRoute("/_authenticated/brand/outfit-offers")({
  component: BrandOutfitOffersPage,
});

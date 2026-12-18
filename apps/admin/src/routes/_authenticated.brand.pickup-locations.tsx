import { createFileRoute } from "@tanstack/react-router";

import { BrandPickupLocationsPage } from "@/features/brand-pickup-locations/components/BrandPickupLocationsPage";

export const Route = createFileRoute("/_authenticated/brand/pickup-locations")({
  component: BrandPickupLocationsPage,
});

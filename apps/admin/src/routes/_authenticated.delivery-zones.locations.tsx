import { createFileRoute } from "@tanstack/react-router";

import { LocationsPage } from "@/features/locations/components/LocationsPage";

export const Route = createFileRoute("/_authenticated/delivery-zones/locations")({
  component: LocationsPage,
});

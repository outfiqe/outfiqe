import { createFileRoute } from "@tanstack/react-router";

import { BusinessDetailsPage } from "@/features/compliance/business-details/components/BusinessDetailsPage";

export const Route = createFileRoute("/_authenticated/compliance/business-details")({
  component: BusinessDetailsPage,
});

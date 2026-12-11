import { createFileRoute } from "@tanstack/react-router";

import { SellingRequirementsPage } from "@/features/compliance/selling-requirements/components/SellingRequirementsPage";

export const Route = createFileRoute("/_authenticated/compliance/selling-requirements")({
  component: SellingRequirementsPage,
});

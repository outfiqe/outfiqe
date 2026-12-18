import { createFileRoute } from "@tanstack/react-router";

import { CoverageGapsPage } from "@/features/logistics/delivery-coverage/components/CoverageGapsPage";

export const Route = createFileRoute("/_authenticated/delivery-zones/coverage-gaps")({
  component: CoverageGapsPage,
});

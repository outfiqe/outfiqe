import { createFileRoute } from "@tanstack/react-router";

import { BrandOverviewPage } from "@/features/brand-overview/components/BrandOverviewPage";

export const Route = createFileRoute("/_authenticated/brand/")({
  validateSearch: (search: Record<string, unknown>): { range?: string } => ({
    range: typeof search.range === "string" ? search.range : undefined,
  }),
  component: BrandOverviewPage,
});

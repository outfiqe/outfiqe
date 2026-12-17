import { createFileRoute } from "@tanstack/react-router";

import { BrandActivityPage } from "@/features/brand-activity/components/BrandActivityPage";

export const Route = createFileRoute("/_authenticated/brand/activity")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { area?: string; who?: string; from?: string; to?: string } => ({
    area: typeof search.area === "string" ? search.area : undefined,
    who: typeof search.who === "string" ? search.who : undefined,
    from: typeof search.from === "string" ? search.from : undefined,
    to: typeof search.to === "string" ? search.to : undefined,
  }),
  component: BrandActivityPage,
});

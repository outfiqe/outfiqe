import { createFileRoute } from "@tanstack/react-router";

import { BrandEarningsPage } from "@/features/brand-earnings/components/BrandEarningsPage";

export const Route = createFileRoute("/_authenticated/brand/earnings")({
  component: BrandEarningsPage,
});

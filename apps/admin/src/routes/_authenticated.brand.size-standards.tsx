import { createFileRoute } from "@tanstack/react-router";

import { BrandSizeStandardsPage } from "@/features/brand-size-standards/components/BrandSizeStandardsPage";

export const Route = createFileRoute("/_authenticated/brand/size-standards")({
  component: BrandSizeStandardsPage,
});

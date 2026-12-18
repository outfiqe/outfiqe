import { createFileRoute } from "@tanstack/react-router";

import { BrandReturnsPage } from "@/features/brand-returns/components/BrandReturnsPage";

export const Route = createFileRoute("/_authenticated/brand/returns")({
  component: BrandReturnsPage,
});

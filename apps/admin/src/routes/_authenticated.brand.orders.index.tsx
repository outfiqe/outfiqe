import { createFileRoute } from "@tanstack/react-router";

import { BrandOrdersPage } from "@/features/brand-orders/components/BrandOrdersPage";

export const Route = createFileRoute("/_authenticated/brand/orders/")({
  component: BrandOrdersPage,
});

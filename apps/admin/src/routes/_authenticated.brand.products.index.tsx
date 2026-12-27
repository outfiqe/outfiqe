import { createFileRoute } from "@tanstack/react-router";

import { BrandProductsPage } from "@/features/brand-products/components/BrandProductsPage";

export const Route = createFileRoute("/_authenticated/brand/products/")({
  component: BrandProductsPage,
});

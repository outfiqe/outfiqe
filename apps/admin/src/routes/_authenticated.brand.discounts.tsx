import { createFileRoute } from "@tanstack/react-router";

import { BrandDiscountsPage } from "@/features/brand-discounts/components/BrandDiscountsPage";

export const Route = createFileRoute("/_authenticated/brand/discounts")({
  component: BrandDiscountsPage,
});

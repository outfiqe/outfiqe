import { createFileRoute } from "@tanstack/react-router";

import { BrandStaffPage } from "@/features/brand-workspace/components/BrandStaffPage";

export const Route = createFileRoute("/_authenticated/brand/staff")({
  component: BrandStaffPage,
});

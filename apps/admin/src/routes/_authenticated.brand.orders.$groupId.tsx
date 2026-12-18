import { createFileRoute } from "@tanstack/react-router";

import { BrandOrderDetailPage } from "@/features/brand-orders/components/BrandOrderDetailPage";

export const Route = createFileRoute("/_authenticated/brand/orders/$groupId")({
  component: RouteComponent,
});

function RouteComponent() {
  const { groupId } = Route.useParams();
  return <BrandOrderDetailPage groupId={groupId} />;
}

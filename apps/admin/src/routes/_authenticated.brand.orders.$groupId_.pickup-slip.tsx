import { createFileRoute } from "@tanstack/react-router";

import { PickupSlipPrintPage } from "@/features/brand-orders/components/PickupSlipPrintPage";

export const Route = createFileRoute("/_authenticated/brand/orders/$groupId_/pickup-slip")({
  component: RouteComponent,
});

function RouteComponent() {
  const { groupId } = Route.useParams();
  return <PickupSlipPrintPage groupId={groupId} />;
}

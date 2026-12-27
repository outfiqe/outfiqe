import { createFileRoute } from "@tanstack/react-router";

import { BrandProductDetailPage } from "@/features/brand-products/components/BrandProductDetailPage";

export const Route = createFileRoute("/_authenticated/brand/products/$productId")({
  component: RouteComponent,
});

function RouteComponent() {
  const { productId } = Route.useParams();
  return <BrandProductDetailPage productId={productId} />;
}

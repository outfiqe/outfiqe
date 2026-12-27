import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { UserRole } from "@/features/auth/types";
import {
  BrandProductDetailSection,
  brandProductQueryKey,
  getBrandProductServer,
} from "@/features/brand-dashboard";
import { getQueryClient } from "@/shared/lib/getQueryClient";

import { requireDashboardSession } from "../../requireDashboardSession";

export const metadata: Metadata = { title: "Product" };

const DashboardProductPage = async ({ params }: { params: Promise<{ productId: string }> }) => {
  const { productId } = await params;
  const { user, accessToken } = await requireDashboardSession(`/products/${productId}`);
  if (user.role !== UserRole.BRAND_OWNER) redirect("/profile");

  const queryClient = getQueryClient();
  await queryClient.prefetchQuery({
    queryKey: brandProductQueryKey(productId),
    queryFn: () => getBrandProductServer(accessToken, productId),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BrandProductDetailSection productId={productId} />
    </HydrationBoundary>
  );
};

export default DashboardProductPage;

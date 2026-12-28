import { getNextCursorPageParam } from "@outfiqe/utils";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { UserRole } from "@/features/auth/types";
import {
  BRAND_RETURNS_QUERY_KEY,
  getBrandReturnsFirstPageServer,
  ReturnsSection,
} from "@/features/brand-dashboard";
import { getQueryClient } from "@/shared/lib/getQueryClient";

import { requireDashboardSession } from "../requireDashboardSession";

export const metadata: Metadata = { title: "Returns" };

const DashboardReturnsPage = async () => {
  const { user, accessToken } = await requireDashboardSession("/manage-returns");
  if (user.role !== UserRole.BRAND_OWNER) redirect("/profile");

  const queryClient = getQueryClient();
  await queryClient.prefetchInfiniteQuery({
    queryKey: BRAND_RETURNS_QUERY_KEY,
    queryFn: () => getBrandReturnsFirstPageServer(accessToken),
    initialPageParam: undefined,
    getNextPageParam: getNextCursorPageParam,
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ReturnsSection />
    </HydrationBoundary>
  );
};

export default DashboardReturnsPage;

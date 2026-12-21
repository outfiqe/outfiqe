import { findBusinessDetailsGap, hasCoveredMainPickupLocation } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";

import { usePickupLocations } from "@/features/brand-pickup-locations/hooks/usePickupLocations";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";

import { businessDetailsApi } from "../api/businessDetailsApi";

export const BUSINESS_DETAILS_QUERY_KEY = ["brand-business-details"] as const;

export const useProductUploadReadiness = () => {
  const { can, isWorkspaceOwner } = useBrandWorkspaceAccess();
  const canCreateProducts = can(BRAND_PERMISSION.PRODUCTS_CREATE);
  const canManagePickupLocations = can(BRAND_PERMISSION.PICKUP_LOCATIONS_MANAGE);
  const shouldCheckPickup =
    canCreateProducts && (canManagePickupLocations || can(BRAND_PERMISSION.ORDERS_VIEW));
  const shouldCheckBusinessDetails = canCreateProducts && isWorkspaceOwner;

  const pickupLocations = usePickupLocations(shouldCheckPickup);
  const businessDetails = useQuery({
    queryKey: BUSINESS_DETAILS_QUERY_KEY,
    queryFn: () => businessDetailsApi.getOwnOverview(),
    enabled: shouldCheckBusinessDetails,
  });

  const needsCoveredPickupLocation =
    shouldCheckPickup &&
    pickupLocations.isSuccess &&
    !hasCoveredMainPickupLocation(pickupLocations.data);
  const businessDetailsGap =
    shouldCheckBusinessDetails && businessDetails.isSuccess
      ? findBusinessDetailsGap(businessDetails.data)
      : null;

  return {
    needsCoveredPickupLocation,
    canManagePickupLocations,
    businessDetailsGap,
    isUploadBlocked: needsCoveredPickupLocation || businessDetailsGap !== null,
  };
};

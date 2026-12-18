import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { usePickupLocations } from "../hooks/usePickupLocations";
import { PickupLocationCard } from "./PickupLocationCard";
import { PickupLocationFormModal } from "./PickupLocationFormModal";

const ROW_SKELETON_COUNT = 2;

const BrandPickupLocationsPageContent = () => {
  const { data: pickupLocations, isLoading, error } = usePickupLocations();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <div>
      <CrmPageHeader
        title="Pickup locations"
        description="Where Outfiqe riders collect your orders. Orders use your main location."
        actions={<Button onClick={() => setIsAdding(true)}>Add location</Button>}
      />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {isLoading && (
          <div role="status" aria-label="Loading pickup locations" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        )}
        {pickupLocations && pickupLocations.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No pickup location yet. Add the address where you hand over parcels.
          </p>
        )}
        {pickupLocations && pickupLocations.length > 0 && (
          <ul className="space-y-3">
            {pickupLocations.map((pickupLocation) => (
              <PickupLocationCard key={pickupLocation.id} pickupLocation={pickupLocation} />
            ))}
          </ul>
        )}
      </div>

      {isAdding && <PickupLocationFormModal onClose={() => setIsAdding(false)} />}
    </div>
  );
};

export const BrandPickupLocationsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PICKUP_LOCATIONS_MANAGE}>
    <BrandPickupLocationsPageContent />
  </BrandPermissionGate>
);

import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useSizeStandards } from "../hooks/useSizeStandards";
import { SizeStandardCard } from "./SizeStandardCard";
import { SizeStandardFormModal } from "./SizeStandardFormModal";

const ROW_SKELETON_COUNT = 3;

const BrandSizeStandardsPageContent = () => {
  const { getBlockedReason } = useBrandWorkspaceAccess();
  const editBlockedReason = getBlockedReason(BRAND_PERMISSION.PRODUCTS_EDIT);
  const { data: sizeStandards, isLoading, error } = useSizeStandards();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <div>
      <CrmPageHeader
        title="Size standards"
        description="Your own size scales. Each product's sizes come from one of them, and products keep their sizes if you change a standard later."
        actions={
          <Button disabledReason={editBlockedReason} onClick={() => setIsAdding(true)}>
            New size standard
          </Button>
        }
      />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {isLoading && (
          <div role="status" aria-label="Loading size standards" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        )}
        {sizeStandards && sizeStandards.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No size standards yet.
            {editBlockedReason ? "" : " Create one to start adding products."}
          </p>
        )}
        {sizeStandards && sizeStandards.length > 0 && (
          <ul className="space-y-3">
            {sizeStandards.map((sizeStandard) => (
              <SizeStandardCard
                key={sizeStandard.id}
                sizeStandard={sizeStandard}
                editBlockedReason={editBlockedReason}
              />
            ))}
          </ul>
        )}
      </div>

      {isAdding && <SizeStandardFormModal onClose={() => setIsAdding(false)} />}
    </div>
  );
};

export const BrandSizeStandardsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRODUCTS_VIEW}>
    <BrandSizeStandardsPageContent />
  </BrandPermissionGate>
);

import { Button, ConfirmModal, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { PagePendingSkeleton } from "@/components/PagePendingSkeleton";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";
import { useFeatureFlags } from "@/lib/useFeatureFlags";

import { OUTFIT_OFFERS_FEATURE_FLAG } from "../constants/outfitOffersFeature.constants";
import { useBrandOutfitOffers } from "../hooks/useBrandOutfitOffers";
import { useCancelBrandOutfitOffer } from "../hooks/useCancelBrandOutfitOffer";
import { BrandOutfitOfferCard } from "./BrandOutfitOfferCard";

const ROW_SKELETON_COUNT = 3;

const BrandOutfitOffersList = () => {
  const [cancellingOfferId, setCancellingOfferId] = useState<string | null>(null);
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandOutfitOffers();
  const cancelOffer = useCancelBrandOutfitOffer();
  const offers = data?.pages.flatMap((page) => page.items) ?? [];

  const confirmCancellation = () => {
    if (cancellingOfferId === null) return;
    cancelOffer.mutate(cancellingOfferId, { onSettled: () => setCancellingOfferId(null) });
  };

  return (
    <div>
      <CrmPageHeader
        title="Outfit offers"
        description="Money you've offered muses to drop your builds as looks. It is held until the look has stayed up, and refunded if they say no or run out of time."
      />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {cancelOffer.isError && (
          <FormBanner>{getBrandActionErrorMessage(cancelOffer.error)}</FormBanner>
        )}
        {isLoading && (
          <div role="status" aria-label="Loading offers" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        )}
        {data && offers.length === 0 && (
          <p className="text-sm text-muted-foreground">
            You haven&apos;t sent any offers yet. The brand owner sends offers from a locked build.
          </p>
        )}

        {offers.length > 0 && (
          <ul className="space-y-3">
            {offers.map((offer) => (
              <BrandOutfitOfferCard
                key={offer.id}
                offer={offer}
                isCancelling={cancelOffer.isPending && cancelOffer.variables === offer.id}
                onCancel={setCancellingOfferId}
              />
            ))}
          </ul>
        )}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>

      <ConfirmModal
        open={cancellingOfferId !== null}
        title="Cancel this offer?"
        description="The muse is told, and the money you paid is refunded."
        confirmLabel="Cancel offer"
        cancelLabel="Keep offer"
        destructive
        isPending={cancelOffer.isPending}
        onConfirm={confirmCancellation}
        onCancel={() => setCancellingOfferId(null)}
      />
    </div>
  );
};

const BrandOutfitOffersPageContent = () => {
  const { enabledKeys, isPending, isError } = useFeatureFlags();

  if (isPending) return <PagePendingSkeleton />;
  if (isError || enabledKeys.includes(OUTFIT_OFFERS_FEATURE_FLAG)) return <BrandOutfitOffersList />;
  return <CrmPageHeader title="Outfit offers" description="Outfit offers aren't available yet." />;
};

export const BrandOutfitOffersPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.OUTFIT_OFFERS_MANAGE}>
    <BrandOutfitOffersPageContent />
  </BrandPermissionGate>
);

import type { BrandProductsApi } from "@outfiqe/client";
import { useAudienceSummary, useLabelProductAudience, useUnlabelledProducts } from "@outfiqe/hooks";
import { useState } from "react";

import type { BrandPlatformComponents } from "./brandDashboard.types";
import { LabelProductsModal } from "./LabelProductsModal";
import { UnlabelledProductsNotice } from "./UnlabelledProductsNotice";

type LabelUnlabelledProductsProps = Pick<BrandPlatformComponents, "ImageComponent"> & {
  brandProductsApi: BrandProductsApi;
  describeLoadError: (error: unknown) => string;
  describeSaveError: (error: unknown) => string;
  onClose: () => void;
};

const LabelUnlabelledProducts = ({
  ImageComponent,
  brandProductsApi,
  describeLoadError,
  describeSaveError,
  onClose,
}: LabelUnlabelledProductsProps) => {
  const { data, isPending, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useUnlabelledProducts(brandProductsApi);
  const labelAudience = useLabelProductAudience(brandProductsApi);

  return (
    <LabelProductsModal
      ImageComponent={ImageComponent}
      products={data?.pages.flatMap((page) => page.products) ?? []}
      isLoading={isPending}
      loadErrorMessage={error ? describeLoadError(error) : null}
      onRetry={() => void refetch()}
      hasMore={hasNextPage}
      isLoadingMore={isFetchingNextPage}
      onLoadMore={() => void fetchNextPage()}
      savingAudience={labelAudience.isPending ? labelAudience.variables.audience : null}
      saveErrorMessage={labelAudience.error ? describeSaveError(labelAudience.error) : null}
      onLabel={(productIds, audience) => labelAudience.mutate({ productIds, audience })}
      onClose={onClose}
    />
  );
};

type BrandProductAudienceReminderProps = Omit<LabelUnlabelledProductsProps, "onClose"> & {
  isEnabled?: boolean;
  labellingBlockedReason?: string;
};

export const BrandProductAudienceReminder = ({
  isEnabled = true,
  labellingBlockedReason,
  ...labellingProps
}: BrandProductAudienceReminderProps) => {
  const [isLabelling, setIsLabelling] = useState(false);
  const { data: audienceSummary } = useAudienceSummary(labellingProps.brandProductsApi, isEnabled);
  const unlabelledCount = audienceSummary?.unlabelledCount ?? 0;

  return (
    <>
      {unlabelledCount > 0 && (
        <UnlabelledProductsNotice
          unlabelledCount={unlabelledCount}
          blockedReason={labellingBlockedReason}
          onLabelProducts={() => setIsLabelling(true)}
        />
      )}
      {isLabelling && (
        <LabelUnlabelledProducts {...labellingProps} onClose={() => setIsLabelling(false)} />
      )}
    </>
  );
};

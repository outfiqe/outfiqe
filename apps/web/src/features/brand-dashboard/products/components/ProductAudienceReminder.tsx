"use client";

import { LabelProductsModal, UnlabelledProductsNotice } from "@outfiqe/components";
import { useState } from "react";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import {
  useAudienceSummary,
  useLabelProductAudience,
  useUnlabelledProducts,
} from "../hooks/useProductAudienceLabels";

const LabelUnlabelledProducts = ({ onClose }: { onClose: () => void }) => {
  const { data, isPending, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useUnlabelledProducts();
  const labelAudience = useLabelProductAudience();

  return (
    <LabelProductsModal
      ImageComponent={brandPlatformComponents.ImageComponent}
      products={data?.pages.flatMap((page) => page.products) ?? []}
      isLoading={isPending}
      loadErrorMessage={error ? getErrorMessage(error) : null}
      onRetry={() => void refetch()}
      hasMore={hasNextPage}
      isLoadingMore={isFetchingNextPage}
      onLoadMore={() => void fetchNextPage()}
      savingAudience={labelAudience.isPending ? labelAudience.variables.audience : null}
      saveErrorMessage={labelAudience.error ? getErrorMessage(labelAudience.error) : null}
      onLabel={(productIds, audience) => labelAudience.mutate({ productIds, audience })}
      onClose={onClose}
    />
  );
};

export const ProductAudienceReminder = () => {
  const [isLabelling, setIsLabelling] = useState(false);
  const { data: audienceSummary } = useAudienceSummary();
  const unlabelledCount = audienceSummary?.unlabelledCount ?? 0;

  return (
    <>
      {unlabelledCount > 0 && (
        <UnlabelledProductsNotice
          unlabelledCount={unlabelledCount}
          onLabelProducts={() => setIsLabelling(true)}
        />
      )}
      {isLabelling && <LabelUnlabelledProducts onClose={() => setIsLabelling(false)} />}
    </>
  );
};

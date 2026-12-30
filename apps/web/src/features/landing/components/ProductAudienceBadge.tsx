"use client";

import { PRODUCT_AUDIENCE_LABEL, type ProductAudience } from "@outfiqe/utils";

import { useFeatureFlag } from "@/shared/hooks/useFeatureFlag";

export const ProductAudienceBadge = ({ audience }: { audience: ProductAudience }) => {
  const areAudienceLabelsShown = useFeatureFlag("audience_filter");
  if (!areAudienceLabelsShown) return null;

  return (
    <span className="rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground">
      {PRODUCT_AUDIENCE_LABEL[audience]}
    </span>
  );
};

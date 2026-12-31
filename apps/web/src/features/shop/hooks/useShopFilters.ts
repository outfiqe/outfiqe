"use client";

import { PRODUCT_SORT_VALUES, type ProductSort, toProductAudienceParam } from "@outfiqe/utils";
import { useRouter, useSearchParams } from "next/navigation";

import { ALL_AUDIENCES, type AudienceChoice } from "@/shared/components/AudienceFilter";
import { ALL_TYPE_ID } from "@/shared/components/CategoryTypeFilters";
import { useAudienceChoice } from "@/shared/hooks/useAudienceChoice";
import { usePendingSelection } from "@/shared/hooks/usePendingSelection";

const SHOP_BASE_PATH = "/shop";

type ShopFilterParam = "type" | "thrift" | "audience";

const parseSort = (value: string | null): ProductSort | undefined =>
  PRODUCT_SORT_VALUES.find((candidate) => candidate === value);

export const useShopFilters = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { markAudiencePending, ...audienceState } = useAudienceChoice();

  const typeInUrl = searchParams.get("type") ?? ALL_TYPE_ID;
  const thriftOnly = searchParams.get("thrift") === "true";

  const { pendingValue: pendingType, markPending: markTypePending } =
    usePendingSelection<string>(typeInUrl);

  const replaceFilters = (changes: Partial<Record<ShopFilterParam, string | null>>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([name, value]) => {
      if (value) params.set(name, value);
      else params.delete(name);
    });
    router.replace(`${SHOP_BASE_PATH}?${params.toString()}`, { scroll: false });
  };

  const selectType = (typeId: string) => {
    markTypePending(typeId);
    replaceFilters({ type: typeId === ALL_TYPE_ID ? null : typeId });
  };

  const selectAudience = (audience: AudienceChoice) => {
    markAudiencePending(audience);
    replaceFilters({
      audience: audience === ALL_AUDIENCES ? null : toProductAudienceParam(audience),
    });
  };

  return {
    categorySlug: searchParams.get("category"),
    sort: parseSort(searchParams.get("sort")),
    type: pendingType ?? typeInUrl,
    isNavigatingType: pendingType !== null,
    selectType,
    thriftOnly,
    toggleThriftOnly: () => replaceFilters({ thrift: thriftOnly ? null : "true" }),
    ...audienceState,
    selectAudience,
    clearThriftAndAudience: () => replaceFilters({ thrift: null, audience: null }),
  };
};

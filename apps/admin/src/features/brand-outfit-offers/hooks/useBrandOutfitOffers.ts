import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { brandOutfitOffersApi } from "../api/brandOutfitOffersApi";

export const BRAND_OUTFIT_OFFERS_QUERY_KEY = ["brand-outfit-offers"] as const;

export const useBrandOutfitOffers = () =>
  useInfiniteCursorPage(BRAND_OUTFIT_OFFERS_QUERY_KEY, (cursor) =>
    brandOutfitOffersApi.listSent(cursor),
  );

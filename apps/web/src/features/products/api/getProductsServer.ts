import "server-only";

import { type ProductAudience, type ProductSort, toProductAudienceParam } from "@outfiqe/utils";
import { z } from "zod";

import { getServerAccessToken } from "@/features/auth/api/serverAuth";
import {
  type FeedPage,
  feedPageSchema,
  type FeedPost,
} from "@/features/explore/feed/api/exploreFeedSchemas";
import type { ExploreProduct } from "@/features/landing/components/ProductCard";
import { serverApiRequest } from "@/shared/lib/serverApiClient";

import {
  type ProductPage,
  productPageSchema,
  type PublicProduct,
  publicProductSchema,
} from "./productSchemas";
import { toExploreProduct } from "./toExploreProduct";

const productListSchema = z.array(publicProductSchema);

type GetProductsFirstPageServerInput = {
  category?: string;
  type?: string;
  sort?: ProductSort;
  audience?: ProductAudience;
};

export const getProductsFirstPageServer = async ({
  category,
  type,
  sort,
  audience,
}: GetProductsFirstPageServerInput): Promise<ProductPage | null> => {
  try {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (type) params.set("type", type);
    if (sort) params.set("sort", sort);
    if (audience) params.set("audience", toProductAudienceParam(audience));

    const accessToken = await getServerAccessToken();
    const raw = await serverApiRequest<ProductPage>(`/products?${params.toString()}`, {
      accessToken: accessToken ?? undefined,
    });
    return productPageSchema.parse(raw);
  } catch {
    return null;
  }
};

export const getTrendingProductsServer = async (): Promise<ExploreProduct[]> => {
  try {
    const accessToken = await getServerAccessToken();
    const raw = await serverApiRequest<PublicProduct[]>("/products/trending", {
      accessToken: accessToken ?? undefined,
    });
    return productListSchema.parse(raw).map(toExploreProduct);
  } catch {
    return [];
  }
};

export const getSaleProductsServer = async (): Promise<ExploreProduct[]> => {
  try {
    const accessToken = await getServerAccessToken();
    const raw = await serverApiRequest<PublicProduct[]>("/products/sale", {
      accessToken: accessToken ?? undefined,
    });
    return productListSchema.parse(raw).map(toExploreProduct);
  } catch {
    return [];
  }
};

export const getNewArrivalsServer = async (): Promise<ExploreProduct[]> => {
  try {
    const accessToken = await getServerAccessToken();
    const raw = await serverApiRequest<PublicProduct[]>("/products/new-arrivals", {
      accessToken: accessToken ?? undefined,
    });
    return productListSchema.parse(raw).map(toExploreProduct);
  } catch {
    return [];
  }
};

export const getFeaturedCreatorLooksServer = async (): Promise<FeedPost[]> => {
  try {
    const accessToken = await getServerAccessToken();
    const raw = await serverApiRequest<FeedPage>("/creator-looks", {
      accessToken: accessToken ?? undefined,
    });
    return feedPageSchema.parse(raw).posts;
  } catch {
    return [];
  }
};

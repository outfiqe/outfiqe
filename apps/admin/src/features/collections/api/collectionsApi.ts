import { z } from "zod";

import { apiClient } from "@/lib/apiClient";
import { type ProductSummary, productSummarySchema } from "@/lib/productSearchApi";

import {
  type Collection,
  collectionSchema,
  type CollectionStatusValue,
} from "./collectionsSchemas";

const listSchema = z.array(collectionSchema);

export type CreateCollectionInput = {
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  imageAssetId?: string;
};

export const collectionsApi = {
  async list(): Promise<Collection[]> {
    const res = await apiClient.get<Collection[]>("/collections/admin");
    return listSchema.parse(res.data);
  },

  async create(input: CreateCollectionInput): Promise<Collection> {
    const res = await apiClient.post<Collection>("/collections", input);
    return collectionSchema.parse(res.data);
  },

  async setStatus(id: string, status: CollectionStatusValue): Promise<Collection> {
    const res = await apiClient.patch<Collection>(`/collections/${id}`, { status });
    return collectionSchema.parse(res.data);
  },

  async setImage(id: string, imageUrl: string, imageAssetId?: string): Promise<Collection> {
    const res = await apiClient.patch<Collection>(`/collections/${id}`, { imageUrl, imageAssetId });
    return collectionSchema.parse(res.data);
  },

  async listProducts(id: string): Promise<ProductSummary[]> {
    const res = await apiClient.get<ProductSummary[]>(`/collections/admin/${id}/products`);
    return z.array(productSummarySchema).parse(res.data);
  },

  async setProducts(id: string, productIds: string[]): Promise<void> {
    await apiClient.patch(`/collections/${id}/products`, { productIds });
  },
};

import { apiClient } from "@/lib/apiClient";

import { LOCATION_SEARCH_LIMIT } from "../constants/location.constants";
import {
  type LocationChild,
  locationChildrenResultSchema,
  locationSearchResultSchema,
  type LocationView,
  locationViewSchema,
} from "./locationsSchemas";

export type LocationUpdateInput = {
  name?: string;
  isActive?: boolean;
  isDeliveryEnabled?: boolean;
};

export const locationsApi = {
  async listChildren(parentId: string | null): Promise<LocationChild[]> {
    const res = await apiClient.get("/locations", {
      params: parentId === null ? {} : { parentId },
    });
    return locationChildrenResultSchema.parse(res.data).locations;
  },

  async listManagedChildren(parentId: string | null): Promise<LocationChild[]> {
    const res = await apiClient.get("/locations/manage", {
      params: parentId === null ? {} : { parentId },
    });
    return locationChildrenResultSchema.parse(res.data).locations;
  },

  async search(query: string): Promise<LocationView[]> {
    const res = await apiClient.get("/locations/search", {
      params: { q: query, limit: LOCATION_SEARCH_LIMIT },
    });
    return locationSearchResultSchema.parse(res.data).locations;
  },

  async searchManaged(query: string, provinceId: string | null): Promise<LocationView[]> {
    const res = await apiClient.get("/locations/manage/search", {
      params: {
        q: query,
        limit: LOCATION_SEARCH_LIMIT,
        ...(provinceId === null ? {} : { provinceId }),
      },
    });
    return locationSearchResultSchema.parse(res.data).locations;
  },

  async createArea(parentId: string, name: string): Promise<LocationView> {
    const res = await apiClient.post("/locations", { parentId, name });
    return locationViewSchema.parse(res.data);
  },

  async updateLocation(locationId: string, input: LocationUpdateInput): Promise<LocationView> {
    const res = await apiClient.patch(`/locations/${locationId}`, input);
    return locationViewSchema.parse(res.data);
  },
};

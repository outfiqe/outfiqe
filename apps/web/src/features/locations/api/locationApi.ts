import { apiClient } from "@/shared/lib/apiClient";

import { LOCATION_SEARCH_LIMIT } from "../constants/location.constants";
import {
  type LocationChild,
  locationChildrenResultSchema,
  locationSearchResultSchema,
  type LocationView,
  locationViewSchema,
} from "../schemas/locationSchemas";

export const locationApi = {
  async search(query: string): Promise<LocationView[]> {
    const res = await apiClient.get("/locations/search", {
      params: { q: query, limit: LOCATION_SEARCH_LIMIT },
    });
    return locationSearchResultSchema.parse(res.data).locations;
  },

  async listChildren(parentId: string | null): Promise<LocationChild[]> {
    const res = await apiClient.get("/locations", {
      params: parentId === null ? {} : { parentId },
    });
    return locationChildrenResultSchema.parse(res.data).locations;
  },

  async get(locationId: string): Promise<LocationView> {
    const res = await apiClient.get(`/locations/${locationId}`);
    return locationViewSchema.parse(res.data);
  },
};

import { apiClient } from "@/shared/lib/apiClient";

import {
  type LocationChild,
  locationChildrenResultSchema,
  locationCitiesResultSchema,
  type LocationCity,
  type LocationView,
  locationViewSchema,
} from "../schemas/locationSchemas";

export const locationApi = {
  async listChildren(parentId: string | null): Promise<LocationChild[]> {
    const res = await apiClient.get("/locations", {
      params: parentId === null ? {} : { parentId },
    });
    return locationChildrenResultSchema.parse(res.data).locations;
  },

  async listCities(provinceId: string): Promise<LocationCity[]> {
    const res = await apiClient.get("/locations/cities", { params: { provinceId } });
    return locationCitiesResultSchema.parse(res.data).cities;
  },

  async get(locationId: string): Promise<LocationView> {
    const res = await apiClient.get(`/locations/${locationId}`);
    return locationViewSchema.parse(res.data);
  },
};

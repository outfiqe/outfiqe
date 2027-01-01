import type { ApiClient } from "../client";
import {
  type PickupLocation,
  type PickupLocationList,
  pickupLocationListSchema,
  type PickupLocationRequestBody,
  pickupLocationSchema,
} from "./pickupLocationSchemas";

export * from "./pickupLocationForm";
export * from "./pickupLocationSchemas";

const PICKUP_LOCATIONS_PATH = "/logistics/brand/pickup-locations";

export const createPickupLocationsApi = (client: ApiClient) => ({
  async list(): Promise<PickupLocation[]> {
    const { data } = await client.get<PickupLocationList>(PICKUP_LOCATIONS_PATH);
    return pickupLocationListSchema.parse(data).pickupLocations;
  },

  async create(body: PickupLocationRequestBody): Promise<PickupLocation> {
    const { data } = await client.post<PickupLocation>(PICKUP_LOCATIONS_PATH, body);
    return pickupLocationSchema.parse(data);
  },

  async update(locationId: string, body: PickupLocationRequestBody): Promise<PickupLocation> {
    const { data } = await client.put<PickupLocation>(
      `${PICKUP_LOCATIONS_PATH}/${locationId}`,
      body,
    );
    return pickupLocationSchema.parse(data);
  },

  async makeDefault(locationId: string): Promise<void> {
    await client.post(`${PICKUP_LOCATIONS_PATH}/${locationId}/default`);
  },

  async remove(locationId: string): Promise<void> {
    await client.del(`${PICKUP_LOCATIONS_PATH}/${locationId}`);
  },
});

export type PickupLocationsApi = ReturnType<typeof createPickupLocationsApi>;

import { apiClient } from "@/lib/apiClient";

import {
  type AdvanceShipmentInput,
  brandPickupSchema,
  type BrandShipmentDetail,
  brandShipmentDetailSchema,
  type BrandShipmentsPage,
  brandShipmentsPageSchema,
  type ReportUnavailableItemsInput,
  type UnavailableItemReport,
  unavailableItemReportsResponseSchema,
} from "./brandOrdersSchemas";

const FULFILMENT_GROUPS_PATH = "/orders/brand/fulfilment-groups";
const BRAND_PICKUPS_PATH = "/logistics/brand/pickups";

const unavailableItemsPath = (groupId: string) =>
  `${FULFILMENT_GROUPS_PATH}/${groupId}/unavailable-items`;

export const brandOrdersApi = {
  async list(search?: string, cursor?: string): Promise<BrandShipmentsPage> {
    const res = await apiClient.get<BrandShipmentsPage>(FULFILMENT_GROUPS_PATH, {
      params: { search, cursor },
    });
    return brandShipmentsPageSchema.parse(res.data);
  },

  async get(groupId: string): Promise<BrandShipmentDetail> {
    const res = await apiClient.get<BrandShipmentDetail>(`${FULFILMENT_GROUPS_PATH}/${groupId}`);
    return brandShipmentDetailSchema.parse(res.data);
  },

  async advance(groupId: string, input: AdvanceShipmentInput): Promise<BrandShipmentDetail> {
    const res = await apiClient.patch<BrandShipmentDetail>(
      `${FULFILMENT_GROUPS_PATH}/${groupId}`,
      input,
    );
    return brandShipmentDetailSchema.parse(res.data);
  },

  async markReadyForPickup(groupId: string): Promise<void> {
    const res = await apiClient.post(`${BRAND_PICKUPS_PATH}/${groupId}/ready`);
    brandPickupSchema.parse(res.data);
  },

  async requestCancellation(groupId: string, reason: string): Promise<void> {
    await apiClient.post(`${FULFILMENT_GROUPS_PATH}/${groupId}/request-cancellation`, { reason });
  },

  async listUnavailableReports(groupId: string): Promise<UnavailableItemReport[]> {
    const res = await apiClient.get(unavailableItemsPath(groupId));
    return unavailableItemReportsResponseSchema.parse(res.data).requests;
  },

  async reportUnavailable(
    groupId: string,
    input: ReportUnavailableItemsInput,
  ): Promise<UnavailableItemReport[]> {
    const res = await apiClient.post(unavailableItemsPath(groupId), input);
    return unavailableItemReportsResponseSchema.parse(res.data).requests;
  },
};

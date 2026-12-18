import { apiClient } from "@/lib/apiClient";

import {
  type CoverageGap,
  coverageGapsResponseSchema,
} from "../../delivery-coverage/api/coverageSchemas";
import {
  type DeliveryPartner,
  type DeliveryPartnerBody,
  deliveryPartnerSchema,
  deliveryPartnersResponseSchema,
  type PartnerAccountBody,
  type PartnerCoverageBody,
  partnerCoverageResultSchema,
  type PartnerStatusMapping,
  type StatusImport,
  statusImportSchema,
  type WebhookReceiptPage,
  webhookReceiptPageSchema,
  type WebhookReplay,
  webhookReplaySchema,
} from "./partnersSchemas";

const PARTNERS_PATH = "/logistics/admin/partners";

export const partnersApi = {
  async listPartners(): Promise<DeliveryPartner[]> {
    const res = await apiClient.get(PARTNERS_PATH);
    return deliveryPartnersResponseSchema.parse(res.data).partners;
  },

  async getPartner(partnerId: string): Promise<DeliveryPartner> {
    const res = await apiClient.get(`${PARTNERS_PATH}/${partnerId}`);
    return deliveryPartnerSchema.parse(res.data);
  },

  async createPartner(body: DeliveryPartnerBody): Promise<DeliveryPartner> {
    const res = await apiClient.post(PARTNERS_PATH, body);
    return deliveryPartnerSchema.parse(res.data);
  },

  async updatePartner(partnerId: string, body: DeliveryPartnerBody): Promise<DeliveryPartner> {
    const res = await apiClient.put(`${PARTNERS_PATH}/${partnerId}`, body);
    return deliveryPartnerSchema.parse(res.data);
  },

  async saveAccount(
    partnerId: string,
    hubId: string,
    body: PartnerAccountBody,
  ): Promise<DeliveryPartner> {
    const res = await apiClient.put(`${PARTNERS_PATH}/${partnerId}/accounts/${hubId}`, body);
    return deliveryPartnerSchema.parse(res.data);
  },

  async checkCoverage(partnerId: string, body: PartnerCoverageBody): Promise<CoverageGap[]> {
    const res = await apiClient.put(`${PARTNERS_PATH}/${partnerId}/coverage`, body, {
      params: { dryRun: true },
    });
    return coverageGapsResponseSchema.parse(res.data).gaps;
  },

  async replaceCoverage(partnerId: string, body: PartnerCoverageBody): Promise<DeliveryPartner> {
    const res = await apiClient.put(`${PARTNERS_PATH}/${partnerId}/coverage`, body);
    return partnerCoverageResultSchema.parse(res.data).partner;
  },

  async saveStatusMap(
    partnerId: string,
    mappings: PartnerStatusMapping[],
  ): Promise<DeliveryPartner> {
    const res = await apiClient.put(`${PARTNERS_PATH}/${partnerId}/status-map`, { mappings });
    return deliveryPartnerSchema.parse(res.data);
  },

  async listWebhookReceipts(partnerId: string, cursor?: string): Promise<WebhookReceiptPage> {
    const res = await apiClient.get(`${PARTNERS_PATH}/${partnerId}/webhook-receipts`, {
      params: { cursor },
    });
    return webhookReceiptPageSchema.parse(res.data);
  },

  async replayWebhookReceipts(partnerId: string, since: string): Promise<WebhookReplay> {
    const res = await apiClient.post(`${PARTNERS_PATH}/${partnerId}/webhook-receipts/replay`, {
      since,
    });
    return webhookReplaySchema.parse(res.data);
  },

  async importStatuses(
    partnerId: string,
    body: { fileName: string; csv: string },
  ): Promise<StatusImport> {
    const res = await apiClient.post(`${PARTNERS_PATH}/${partnerId}/status-imports`, body);
    return statusImportSchema.parse(res.data);
  },
};

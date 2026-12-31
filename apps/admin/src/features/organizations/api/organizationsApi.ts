import { apiClient } from "@/lib/apiClient";

import {
  type Organization,
  type OrganizationCreationSuggestion,
  organizationCreationSuggestionSchema,
  type OrganizationListItem,
  organizationListItemSchema,
  type OrganizationListPage,
  organizationListPageSchema,
  organizationSchema,
} from "./organizationsSchemas";

export const organizationsApi = {
  async list(searchTerm: string, cursor?: string): Promise<OrganizationListPage> {
    const res = await apiClient.get<OrganizationListPage>("/crm/organizations", {
      params: { q: searchTerm || undefined, cursor },
    });
    return organizationListPageSchema.parse(res.data);
  },

  async suggestFromBrand(brandId: string): Promise<OrganizationCreationSuggestion> {
    const res = await apiClient.get<OrganizationCreationSuggestion>("/crm/organizations/suggest", {
      params: { brandId },
    });
    return organizationCreationSuggestionSchema.parse(res.data);
  },

  async create(input: {
    name: string;
    subdomain: string;
    targetOwnerUserId: string;
    linkedBrandId: string;
  }): Promise<Organization> {
    const res = await apiClient.post<Organization>("/crm/organizations", input);
    return organizationSchema.parse(res.data);
  },

  async grantTrial(
    organizationId: string,
    input: { days: number; staffSeats: number },
  ): Promise<OrganizationListItem> {
    const res = await apiClient.post<OrganizationListItem>(
      `/crm/organizations/${organizationId}/trial`,
      input,
    );
    return organizationListItemSchema.parse(res.data);
  },

  async sendToBrandOwner(organizationId: string): Promise<OrganizationListItem> {
    const res = await apiClient.post<OrganizationListItem>(
      `/crm/organizations/${organizationId}/owner-handoff`,
    );
    return organizationListItemSchema.parse(res.data);
  },

  async endTrial(organizationId: string): Promise<OrganizationListItem> {
    const res = await apiClient.del<OrganizationListItem>(
      `/crm/organizations/${organizationId}/trial`,
    );
    return organizationListItemSchema.parse(res.data);
  },
};

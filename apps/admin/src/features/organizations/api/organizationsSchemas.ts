import { OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { z } from "zod";

const linkedOrganizationRefSchema = z.object({ id: z.string(), name: z.string() });

export const organizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  subdomain: z.string(),
  plan: z.string(),
  linkedBrandId: z.string().nullable(),
  linkedBrandName: z.string().nullable(),
  createdAt: z.string(),
});
export type Organization = z.infer<typeof organizationSchema>;

export const ownerHandoffSchema = z.object({
  status: z.enum(OWNER_HANDOFF_STATUS),
  expiresAt: z.string().nullable(),
  ownerName: z.string().nullable(),
});
export type OwnerHandoff = z.infer<typeof ownerHandoffSchema>;

export const organizationListItemSchema = organizationSchema.extend({
  memberCount: z.number(),
  ownerName: z.string().nullable(),
  subscriptionStatus: z.string().nullable(),
  lastCrmActivityAt: z.string().nullable(),
  ownerHandoff: ownerHandoffSchema.nullable(),
});
export type OrganizationListItem = z.infer<typeof organizationListItemSchema>;

export const organizationListPageSchema = z.object({
  organizations: z.array(organizationListItemSchema),
  nextCursor: z.string().nullable(),
});
export type OrganizationListPage = z.infer<typeof organizationListPageSchema>;

export const organizationCreationSuggestionSchema = z.object({
  brandId: z.string(),
  brandName: z.string(),
  ownerUserId: z.string(),
  ownerName: z.string(),
  suggestedSubdomain: z.string(),
  ownerExistingOrganizations: z.array(linkedOrganizationRefSchema),
  existingOrganizationForBrand: linkedOrganizationRefSchema.nullable(),
});
export type OrganizationCreationSuggestion = z.infer<typeof organizationCreationSuggestionSchema>;

import { z } from "zod";

import { PolicyAcceptanceSource, PolicyDocumentType } from "#generated/prisma/enums.js";

import {
  ACCEPTED_VERSION_IDS_MAX,
  DEFAULT_POLICY_PAGE_SIZE,
  EMAIL_FILTER_MAX_LENGTH,
  MAX_POLICY_PAGE_SIZE,
  POLICY_AUDIENCE,
  POLICY_BODY_MAX_LENGTH,
  POLICY_CHANGE_SUMMARY_MAX_LENGTH,
  POLICY_TITLE_MAX_LENGTH,
  SIGNATORY_FIELD_MAX_LENGTH,
  SIGNATORY_FIELD_MIN_LENGTH,
} from "./policy.constants.js";

const documentTypeSchema = z.enum(PolicyDocumentType);
const pageLimitSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(MAX_POLICY_PAGE_SIZE)
  .default(DEFAULT_POLICY_PAGE_SIZE);
const versionNumberSchema = z.coerce.number().int().positive();
const titleSchema = z.string().trim().min(1).max(POLICY_TITLE_MAX_LENGTH);
const bodyTextSchema = z.string().trim().min(1).max(POLICY_BODY_MAX_LENGTH);
const changeSummarySchema = z.string().trim().min(1).max(POLICY_CHANGE_SUMMARY_MAX_LENGTH);
const signatoryFieldSchema = z
  .string()
  .trim()
  .min(SIGNATORY_FIELD_MIN_LENGTH)
  .max(SIGNATORY_FIELD_MAX_LENGTH);

export const acceptedPolicyVersionIdsSchema = z.array(z.uuid()).max(ACCEPTED_VERSION_IDS_MAX);

export const documentTypeParamSchema = z.object({ documentType: documentTypeSchema });

export const publicVersionParamSchema = z.object({
  documentType: documentTypeSchema,
  versionNumber: versionNumberSchema,
});

export const versionIdParamSchema = z.object({ versionId: z.uuid() });

export const versionHistoryQuerySchema = z.object({
  cursor: versionNumberSchema.optional(),
  limit: pageLimitSchema,
});

export const ownStatusQuerySchema = z.object({
  audience: z.enum(POLICY_AUDIENCE).optional(),
});

export const ownAcceptancesQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: pageLimitSchema,
});

export const acceptPoliciesSchema = z.object({
  versionIds: acceptedPolicyVersionIdsSchema.min(1),
  signatoryName: signatoryFieldSchema.optional(),
  signatoryRole: signatoryFieldSchema.optional(),
  source: z
    .enum(PolicyAcceptanceSource)
    .extract(["PROMPT", "SETTINGS", "SOCIAL_SIGN_IN"])
    .default(PolicyAcceptanceSource.PROMPT),
});

export const createDraftSchema = z.object({
  title: titleSchema,
  body: bodyTextSchema,
  changeSummary: changeSummarySchema.nullable().optional(),
  requiresReacceptance: z.boolean(),
});

export const updateDraftSchema = createDraftSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { error: "Nothing to change." });

export const publishVersionSchema = z.object({
  effectiveAt: z.iso.datetime({ offset: true }).optional(),
});

export const adminAcceptancesQuerySchema = z.object({
  documentType: documentTypeSchema.optional(),
  versionId: z.uuid().optional(),
  userEmail: z.string().trim().min(1).max(EMAIL_FILTER_MAX_LENGTH).optional(),
  brandId: z.uuid().optional(),
  cursor: z.uuid().optional(),
  limit: pageLimitSchema,
});

export type OwnStatusQuery = z.infer<typeof ownStatusQuerySchema>;
export type DocumentTypeParam = z.infer<typeof documentTypeParamSchema>;
export type PublicVersionParam = z.infer<typeof publicVersionParamSchema>;
export type VersionIdParam = z.infer<typeof versionIdParamSchema>;
export type VersionHistoryQuery = z.infer<typeof versionHistoryQuerySchema>;
export type OwnAcceptancesQuery = z.infer<typeof ownAcceptancesQuerySchema>;
export type AcceptPoliciesBody = z.infer<typeof acceptPoliciesSchema>;
export type CreateDraftBody = z.infer<typeof createDraftSchema>;
export type UpdateDraftBody = z.infer<typeof updateDraftSchema>;
export type PublishVersionBody = z.infer<typeof publishVersionSchema>;
export type AdminAcceptancesQuery = z.infer<typeof adminAcceptancesQuerySchema>;

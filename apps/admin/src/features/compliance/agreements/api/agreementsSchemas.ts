import { z } from "zod";

import { POLICY_DOCUMENT_TYPE_VALUES } from "../../constants/policyDocuments";

export const POLICY_TITLE_MAX_LENGTH = 200;
export const POLICY_BODY_MAX_LENGTH = 60_000;
export const POLICY_CHANGE_SUMMARY_MAX_LENGTH = 1_000;

export const policyVersionSummarySchema = z.object({
  id: z.string(),
  documentType: z.enum(POLICY_DOCUMENT_TYPE_VALUES),
  versionNumber: z.number(),
  title: z.string(),
  changeSummary: z.string().nullable(),
  requiresReacceptance: z.boolean(),
  effectiveAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  status: z.enum(["DRAFT", "PUBLISHED"]),
});
export type PolicyVersionSummary = z.infer<typeof policyVersionSummarySchema>;

export const policyVersionSchema = policyVersionSummarySchema.extend({ body: z.string() });
export type PolicyVersion = z.infer<typeof policyVersionSchema>;

export const policyVersionPageSchema = z
  .object({
    versions: z.array(policyVersionSummarySchema),
    nextCursor: z.number().nullable(),
  })
  .transform(({ versions, nextCursor }) => ({
    versions,
    nextCursor: nextCursor === null ? null : String(nextCursor),
  }));
export type PolicyVersionPage = z.infer<typeof policyVersionPageSchema>;

export const policyDraftFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(POLICY_TITLE_MAX_LENGTH),
  body: z.string().trim().min(1, "Enter the document text.").max(POLICY_BODY_MAX_LENGTH),
  changeSummary: z.string().trim().max(POLICY_CHANGE_SUMMARY_MAX_LENGTH),
  requiresReacceptance: z.boolean(),
});
export type PolicyDraftFormValues = z.infer<typeof policyDraftFormSchema>;

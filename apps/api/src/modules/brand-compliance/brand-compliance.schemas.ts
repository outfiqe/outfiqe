import { APPROVAL_NOTE_MAX_LENGTH, APPROVAL_NOTE_MIN_LENGTH } from "@outfiqe/utils";
import { z } from "zod";

import {
  BrandBusinessType,
  BrandVerificationDocumentKind,
  BrandVerificationStatus,
} from "#generated/prisma/enums.js";
import { phoneSchema } from "#lib/phone.utils.js";

import {
  DEFAULT_VERIFICATION_PAGE_SIZE,
  MAX_VERIFICATION_PAGE_SIZE,
  NOT_SUBMITTED_FILTER,
  REVIEW_REASON_MAX_LENGTH,
  VERIFICATION_ADDRESS_MAX_LENGTH,
  VERIFICATION_CONTACT_MAX_LENGTH,
  VERIFICATION_NAME_MAX_LENGTH,
  VERIFICATION_REFERENCE_MAX_LENGTH,
  VERIFICATION_RETURN_TERMS_MAX_LENGTH,
} from "./brand-compliance.constants.js";

const requiredText = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const nameSchema = requiredText(VERIFICATION_NAME_MAX_LENGTH);
const referenceSchema = requiredText(VERIFICATION_REFERENCE_MAX_LENGTH);
const reviewReasonSchema = requiredText(REVIEW_REASON_MAX_LENGTH);
const submittedAtSchema = z.iso.datetime({ offset: true });

export const saveVerificationSchema = z
  .object({
    legalName: nameSchema,
    businessType: z.enum(BrandBusinessType),
    registrationNumber: referenceSchema,
    registrationAuthority: nameSchema,
    panNumber: referenceSchema,
    isVatRegistered: z.boolean(),
    vatNumber: referenceSchema.nullable().optional(),
    registeredAddress: requiredText(VERIFICATION_ADDRESS_MAX_LENGTH),
    representativeName: nameSchema,
    representativeRole: nameSchema,
    representativePhone: phoneSchema,
    representativeEmail: z.email(),
    complaintContact: requiredText(VERIFICATION_CONTACT_MAX_LENGTH),
    returnTerms: requiredText(VERIFICATION_RETURN_TERMS_MAX_LENGTH),
  })
  .refine(({ isVatRegistered, vatNumber }) => !isVatRegistered || Boolean(vatNumber), {
    path: ["vatNumber"],
    error: "Add the VAT number of a VAT-registered business.",
  });

export const uploadDocumentSchema = z.object({ kind: z.enum(BrandVerificationDocumentKind) });

export const ownDocumentParamSchema = z.object({ documentId: z.uuid() });

export const brandIdParamSchema = z.object({ brandId: z.uuid() });

export const brandDocumentParamSchema = z.object({ brandId: z.uuid(), documentId: z.uuid() });

export const listVerificationsQuerySchema = z.object({
  status: z.enum([NOT_SUBMITTED_FILTER, ...Object.values(BrandVerificationStatus)]).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_VERIFICATION_PAGE_SIZE)
    .default(DEFAULT_VERIFICATION_PAGE_SIZE),
});

export const approveVerificationSchema = z.object({
  submittedAt: submittedAtSchema,
  note: z.string().trim().min(APPROVAL_NOTE_MIN_LENGTH).max(APPROVAL_NOTE_MAX_LENGTH),
});

export const rejectVerificationSchema = z.object({
  submittedAt: submittedAtSchema,
  reason: reviewReasonSchema,
});

export const reopenVerificationSchema = z.object({ reason: reviewReasonSchema.optional() });

export const sellingEnforcementSchema = z.object({ enforced: z.boolean() });

export type SaveVerificationBody = z.infer<typeof saveVerificationSchema>;
export type UploadDocumentBody = z.infer<typeof uploadDocumentSchema>;
export type OwnDocumentParam = z.infer<typeof ownDocumentParamSchema>;
export type BrandIdParam = z.infer<typeof brandIdParamSchema>;
export type BrandDocumentParam = z.infer<typeof brandDocumentParamSchema>;
export type ListVerificationsQuery = z.infer<typeof listVerificationsQuerySchema>;
export type ApproveVerificationBody = z.infer<typeof approveVerificationSchema>;
export type RejectVerificationBody = z.infer<typeof rejectVerificationSchema>;
export type ReopenVerificationBody = z.infer<typeof reopenVerificationSchema>;
export type SellingEnforcementBody = z.infer<typeof sellingEnforcementSchema>;

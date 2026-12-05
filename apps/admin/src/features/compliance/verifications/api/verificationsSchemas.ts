import type {
  BrandBusinessType,
  BrandOutstandingRequirement,
  BrandSellingBlocker,
  BrandVerificationDocumentKind,
  BrandVerificationStatus,
} from "@outfiqe/types";
import { z } from "zod";

export const VERIFICATION_STATUS_VALUES = [
  "SUBMITTED",
  "VERIFIED",
  "REJECTED",
] as const satisfies readonly BrandVerificationStatus[];

export const NOT_SUBMITTED_STATUS = "NOT_SUBMITTED";

export type VerificationStatusFilter = BrandVerificationStatus | typeof NOT_SUBMITTED_STATUS;

const businessTypeValues = [
  "SOLE_PROPRIETORSHIP",
  "PARTNERSHIP",
  "PRIVATE_LIMITED",
  "PUBLIC_LIMITED",
  "COOPERATIVE",
  "OTHER",
] as const satisfies readonly BrandBusinessType[];

const documentKindValues = [
  "BUSINESS_REGISTRATION",
  "TAX_REGISTRATION",
  "REPRESENTATIVE_AUTHORITY",
  "OTHER",
] as const satisfies readonly BrandVerificationDocumentKind[];

const outstandingRequirementValues = [
  "VERIFICATION_NOT_SUBMITTED",
  "VERIFICATION_AWAITING_REVIEW",
  "VERIFICATION_REJECTED",
  "SELLER_AGREEMENT_NOT_ACCEPTED",
] as const satisfies readonly BrandOutstandingRequirement[];

const sellingBlockerValues = [
  "ACCOUNT_SUSPENDED",
  "REQUIREMENTS_OUTSTANDING",
] as const satisfies readonly BrandSellingBlocker[];

export const verificationListItemSchema = z.object({
  brandId: z.string(),
  brandName: z.string(),
  accountStatus: z.string(),
  isSellingHeld: z.boolean(),
  verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).nullable(),
  legalName: z.string().nullable(),
  submittedAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
});
export type VerificationListItem = z.infer<typeof verificationListItemSchema>;

export const verificationPageSchema = z.object({
  brands: z.array(verificationListItemSchema),
  nextCursor: z.string().nullable(),
});
export type VerificationPage = z.infer<typeof verificationPageSchema>;

export const verificationRecordSchema = z.object({
  status: z.enum(VERIFICATION_STATUS_VALUES),
  legalName: z.string(),
  businessType: z.enum(businessTypeValues),
  registrationNumber: z.string(),
  registrationAuthority: z.string(),
  panNumber: z.string(),
  isVatRegistered: z.boolean(),
  vatNumber: z.string().nullable(),
  registeredAddress: z.string(),
  representativeName: z.string(),
  representativeRole: z.string(),
  representativePhone: z.string(),
  representativeEmail: z.string(),
  complaintContact: z.string(),
  returnTerms: z.string(),
  submittedAt: z.string(),
  reviewedAt: z.string().nullable(),
  rejectionReason: z.string().nullable(),
});
export type VerificationRecord = z.infer<typeof verificationRecordSchema>;

export const reviewedVerificationRecordSchema = verificationRecordSchema.extend({
  approvalNote: z.string().nullable(),
  reviewedByName: z.string().nullable(),
});

export const verificationDocumentSchema = z.object({
  id: z.string(),
  kind: z.enum(documentKindValues),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  createdAt: z.string(),
});
export type VerificationDocument = z.infer<typeof verificationDocumentSchema>;

export const verificationDetailSchema = z.object({
  brand: z.object({
    id: z.string(),
    name: z.string(),
    accountStatus: z.string(),
    sellingHeldAt: z.string().nullable(),
    suspendedAt: z.string().nullable(),
    suspensionReason: z.string().nullable(),
    suspensionExpiresAt: z.string().nullable(),
  }),
  verification: reviewedVerificationRecordSchema.nullable(),
  documents: z.array(verificationDocumentSchema),
  pendingSellerAgreement: z.object({ title: z.string(), versionNumber: z.number() }).nullable(),
  outstandingRequirements: z.array(z.enum(outstandingRequirementValues)),
  selling: z.object({
    isEnforced: z.boolean(),
    isHeld: z.boolean(),
    canSell: z.boolean(),
    blockers: z.array(z.enum(sellingBlockerValues)),
  }),
});
export type VerificationDetail = z.infer<typeof verificationDetailSchema>;

import type {
  AccountStatus,
  BrandBusinessType,
  BrandVerificationDocumentKind,
  BrandVerificationStatus,
} from "#generated/prisma/enums.js";
import type { PlatformCommissionRuleView } from "#modules/brand-payouts/brand-payout.types.js";
import type { OwnAcceptanceRecord, PendingDocument } from "#modules/policies/policy.types.js";

import type { OUTSTANDING_REQUIREMENT, SELLING_BLOCKER } from "./brand-compliance.constants.js";

export type OutstandingRequirement =
  (typeof OUTSTANDING_REQUIREMENT)[keyof typeof OUTSTANDING_REQUIREMENT];

export type SellingBlocker = (typeof SELLING_BLOCKER)[keyof typeof SELLING_BLOCKER];

export type VerificationDetails = {
  legalName: string;
  businessType: BrandBusinessType;
  registrationNumber: string;
  registrationAuthority: string;
  panNumber: string;
  isVatRegistered: boolean;
  vatNumber: string | null;
  registeredAddress: string;
  representativeName: string;
  representativeRole: string;
  representativePhone: string;
  representativeEmail: string;
  complaintContact: string;
  returnTerms: string;
};

export type VerificationRecord = VerificationDetails & {
  status: BrandVerificationStatus;
  submittedAt: Date;
  reviewedAt: Date | null;
  rejectionReason: string | null;
};

export type ReviewedVerificationRecord = VerificationRecord & {
  approvalNote: string | null;
  reviewedByName: string | null;
};

export type VerificationDocumentRecord = {
  id: string;
  kind: BrandVerificationDocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
};

export type VerificationDocumentContent = {
  fileName: string;
  mimeType: string;
  content: Uint8Array;
};

export type NewVerificationDocument = {
  kind: BrandVerificationDocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  content: Uint8Array<ArrayBuffer>;
  uploadedById: string;
};

export type ComplianceBrand = {
  id: string;
  name: string;
  accountStatus: AccountStatus;
  sellingHeldAt: Date | null;
  suspendedAt: Date | null;
  suspensionReason: string | null;
  suspensionExpiresAt: Date | null;
};

export type SellingStanding = {
  isEnforced: boolean;
  isHeld: boolean;
  canSell: boolean;
  blockers: SellingBlocker[];
};

export type BrandStanding = {
  pendingSellerAgreement: PendingDocument | null;
  outstandingRequirements: OutstandingRequirement[];
  selling: SellingStanding;
};

export type CommissionExemptionSummary = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
};

export type BrandComplianceOverview = {
  brand: { id: string; name: string };
  account: {
    status: AccountStatus;
    suspendedAt: Date | null;
    suspensionReason: string | null;
    suspensionExpiresAt: Date | null;
  };
  verification: VerificationRecord | null;
  documents: VerificationDocumentRecord[];
  agreement: { pendingDocument: PendingDocument | null; history: OwnAcceptanceRecord[] };
  commission: {
    rule: PlatformCommissionRuleView | null;
    exemptions: CommissionExemptionSummary[];
  };
  settlement: { holdDays: number };
  selling: SellingStanding;
  outstandingRequirements: OutstandingRequirement[];
};

export type VerificationListItem = {
  brandId: string;
  brandName: string;
  accountStatus: AccountStatus;
  isSellingHeld: boolean;
  verificationStatus: BrandVerificationStatus | null;
  legalName: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
};

export type VerificationPage = {
  brands: VerificationListItem[];
  nextCursor: string | null;
};

export type VerificationReviewDetail = BrandStanding & {
  brand: ComplianceBrand;
  verification: ReviewedVerificationRecord | null;
  documents: VerificationDocumentRecord[];
};

export type SellingEnforcementReadiness = {
  isEnforced: boolean;
  isSellerAgreementPublished: boolean;
  activeBrandCount: number;
  activeBrandsNotMeetingRequirementsCount: number;
  heldActiveBrandCount: number;
};

import type {
  PolicyAcceptanceSource,
  PolicyDocumentType,
  PolicyVersionStatus,
  UserRole,
} from "#generated/prisma/enums.js";

import type { PolicyAudience } from "./policy.constants.js";

export type PolicyPrincipal = { userId: string; role: UserRole };

export type PublishedVersionSummary = {
  id: string;
  documentType: PolicyDocumentType;
  versionNumber: number;
  title: string;
  effectiveAt: Date;
  requiresReacceptance: boolean;
};

export type DocumentRequirement = {
  documentType: PolicyDocumentType;
  audience: PolicyAudience;
  currentVersion: PublishedVersionSummary;
  satisfyingVersionIds: string[];
  isInForce: boolean;
};

export type PendingDocument = {
  documentType: PolicyDocumentType;
  audience: PolicyAudience;
  versionId: string;
  versionNumber: number;
  title: string;
  effectiveAt: Date;
};

export type AgreementStatus = { pendingDocuments: PendingDocument[] };

export type AcceptanceRequestContext = {
  ipAddress: string | null;
  userAgent: string | null;
};

export type AccountCreationAcceptance = AcceptanceRequestContext & {
  versionIds?: string[];
};

export type NewPolicyAcceptance = AcceptanceRequestContext & {
  policyVersionId: string;
  userId: string;
  brandId: string | null;
  signatoryName: string | null;
  signatoryRole: string | null;
  source: PolicyAcceptanceSource;
};

export type PublicPolicyVersionSummary = {
  id: string;
  documentType: PolicyDocumentType;
  versionNumber: number;
  title: string;
  changeSummary: string | null;
  requiresReacceptance: boolean;
  effectiveAt: Date | null;
  publishedAt: Date | null;
};

export type PublicPolicyVersion = PublicPolicyVersionSummary & { body: string };

export type AdminPolicyVersionSummary = PublicPolicyVersionSummary & {
  status: PolicyVersionStatus;
  createdById: string;
  publishedById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AdminPolicyVersion = AdminPolicyVersionSummary & { body: string };

export type VersionNumberPage<Version> = {
  versions: Version[];
  nextCursor: number | null;
};

export type OwnAcceptanceRecord = {
  id: string;
  versionId: string;
  documentType: PolicyDocumentType;
  versionNumber: number;
  title: string;
  brandId: string | null;
  signatoryName: string | null;
  signatoryRole: string | null;
  source: PolicyAcceptanceSource;
  acceptedAt: Date;
};

export type AdminAcceptanceRecord = OwnAcceptanceRecord & {
  userId: string;
  userName: string;
  userEmail: string;
  brandName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

export type AcceptancePage<Acceptance> = {
  acceptances: Acceptance[];
  nextCursor: string | null;
};

export type AcceptanceCount = {
  documentType: PolicyDocumentType;
  versionId: string;
  versionNumber: number;
  acceptedCount: number;
  pendingCount: number;
};

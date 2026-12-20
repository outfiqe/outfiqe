export type PlatformBusinessDetailField =
  | "legalName"
  | "registeredAddress"
  | "registrationNumber"
  | "registrationAuthority"
  | "panOrVatNumber"
  | "ecommerceListingNumber"
  | "contactEmail"
  | "contactPhone"
  | "grievanceOfficerName"
  | "grievanceOfficerEmail"
  | "grievanceOfficerPhone"
  | "grievanceOfficerAddress";

export type PlatformBusinessDetails = Partial<Record<PlatformBusinessDetailField, string>>;

export type SellerDisclosure = {
  legalName: string;
  registeredAddress: string;
  panNumber: string;
  vatNumber: string | null;
  complaintContact: string;
  returnTerms: string;
};

export type AccountClosureStatus = "PENDING" | "COMPLETED" | "CANCELLED" | "REOPENED";

export type AccountClosureBlocker =
  | "OPEN_ORDERS"
  | "RECENT_DELIVERIES"
  | "UNSETTLED_REFUNDS"
  | "OPEN_DELIVERY_DISPUTES"
  | "OPEN_OUTFIT_OFFERS"
  | "EARNINGS_PENDING"
  | "WITHDRAWAL_IN_PROGRESS"
  | "BALANCE_TO_WITHDRAW"
  | "ACTIVE_DELIVERY_TASKS"
  | "BANK_ACCOUNT_NEEDED"
  | "BRAND_ORDERS_OPEN"
  | "BRAND_EARNINGS_PENDING"
  | "BRAND_BALANCE_TO_WITHDRAW"
  | "BRAND_WITHDRAWAL_IN_PROGRESS";

export type AccountClosureRoute = "IMMEDIATE" | "STAFF_REVIEW";

export type AccountClosureSmallBalance = {
  amount: number;
  minimumWithdrawal: number;
  canForfeit: boolean;
};

export type AccountClosureOptionsView = {
  closureRoute: AccountClosureRoute;
  requiresPassword: boolean;
  smallBalance: AccountClosureSmallBalance | null;
};

export type AccountClosureSource = "SELF_SERVICE" | "FACEBOOK_DATA_DELETION";

export type AccountClosureRequestView = {
  id: string;
  status: AccountClosureStatus;
  source: AccountClosureSource;
  reason: string | null;
  confirmationCode: string;
  requestedAt: string;
  resolvedAt: string | null;
};

export type AdminAccountClosureRequestView = AccountClosureRequestView & {
  reopenedAt: string | null;
  resolutionNote: string | null;
  resolvedByName: string | null;
  balanceOwed: number;
  forfeitedBalanceAmount: number | null;
  hasOpenFinalPayout: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    accountStatus: string;
  };
};

export type AdminAccountClosureRequestPage = {
  requests: AdminAccountClosureRequestView[];
  nextCursor: string | null;
};

export type PolicyDocumentType =
  | "TERMS_OF_SERVICE"
  | "PRIVACY_POLICY"
  | "SELLER_AGREEMENT"
  | "CREATOR_TERMS"
  | "RETURNS_POLICY"
  | "SHIPPING_POLICY"
  | "COOKIE_POLICY"
  | "COMMUNITY_GUIDELINES";

export type PolicyAudience = "USER" | "BRAND" | "CREATOR" | "COMMUNITY";

export type PolicyAcceptanceSource =
  "REGISTRATION" | "SOCIAL_SIGN_IN" | "INVITE" | "PROMPT" | "SETTINGS" | "BRAND_APPLICATION";

export type PublicPolicyVersionSummary = {
  id: string;
  documentType: PolicyDocumentType;
  versionNumber: number;
  title: string;
  changeSummary: string | null;
  requiresReacceptance: boolean;
  effectiveAt: string | null;
  publishedAt: string | null;
};

export type PublicPolicyVersion = PublicPolicyVersionSummary & { body: string };

export type PendingPolicyDocument = {
  documentType: PolicyDocumentType;
  audience: PolicyAudience;
  versionId: string;
  versionNumber: number;
  title: string;
  effectiveAt: string;
};

export type AgreementStatus = { pendingDocuments: PendingPolicyDocument[] };

export type OwnPolicyAcceptance = {
  id: string;
  versionId: string;
  documentType: PolicyDocumentType;
  versionNumber: number;
  title: string;
  brandId: string | null;
  signatoryName: string | null;
  signatoryRole: string | null;
  source: PolicyAcceptanceSource;
  acceptedAt: string;
};

export type OwnPolicyAcceptancePage = {
  acceptances: OwnPolicyAcceptance[];
  nextCursor: string | null;
};

export type BrandVerificationStatus = "SUBMITTED" | "VERIFIED" | "REJECTED";

export type BrandBusinessType =
  | "SOLE_PROPRIETORSHIP"
  | "PARTNERSHIP"
  | "PRIVATE_LIMITED"
  | "PUBLIC_LIMITED"
  | "COOPERATIVE"
  | "OTHER";

export type BrandVerificationDocumentKind =
  "BUSINESS_REGISTRATION" | "TAX_REGISTRATION" | "REPRESENTATIVE_AUTHORITY" | "OTHER";

export type BrandVerificationDetails = {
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

export type BrandVerificationView = BrandVerificationDetails & {
  status: BrandVerificationStatus;
  submittedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
};

export type BrandVerificationDocumentView = {
  id: string;
  kind: BrandVerificationDocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

export type BrandOutstandingRequirement =
  | "VERIFICATION_NOT_SUBMITTED"
  | "VERIFICATION_AWAITING_REVIEW"
  | "VERIFICATION_REJECTED"
  | "SELLER_AGREEMENT_NOT_ACCEPTED";

export type BrandSellingBlocker = "ACCOUNT_SUSPENDED" | "REQUIREMENTS_OUTSTANDING";

export type BrandCommissionTier = {
  id: string;
  minPrice: number;
  maxPrice: number | null;
  feeType: "FLAT" | "PERCENT";
  flatAmount: number | null;
  ratePercent: number | null;
};

export type BrandComplianceOverview = {
  brand: { id: string; name: string };
  account: {
    status: string;
    suspendedAt: string | null;
    suspensionReason: string | null;
    suspensionExpiresAt: string | null;
  };
  verification: BrandVerificationView | null;
  documents: BrandVerificationDocumentView[];
  agreement: { pendingDocument: PendingPolicyDocument | null; history: OwnPolicyAcceptance[] };
  commission: {
    rule: { minimumFeePerUnit: number; tiers: BrandCommissionTier[] } | null;
    exemptions: { id: string; startsAt: string; endsAt: string; isActive: boolean }[];
  };
  settlement: { holdDays: number };
  selling: {
    isEnforced: boolean;
    isHeld: boolean;
    canSell: boolean;
    blockers: BrandSellingBlocker[];
  };
  outstandingRequirements: BrandOutstandingRequirement[];
};

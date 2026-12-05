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

export type AccountClosureStatus = "PENDING" | "COMPLETED" | "CANCELLED";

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
  resolutionNote: string | null;
  resolvedByName: string | null;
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

export type PolicyAudience = "USER" | "BRAND" | "CREATOR";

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

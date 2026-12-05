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

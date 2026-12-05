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

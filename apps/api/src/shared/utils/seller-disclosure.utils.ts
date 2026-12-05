import type { SellerDisclosure } from "@outfiqe/types";

import { BrandVerificationStatus } from "#generated/prisma/enums.js";

export const SELLER_VERIFICATION_SELECT = {
  status: true,
  legalName: true,
  registeredAddress: true,
  panNumber: true,
  isVatRegistered: true,
  vatNumber: true,
  complaintContact: true,
  returnTerms: true,
} as const;

type SellerVerification = Omit<SellerDisclosure, "vatNumber"> & {
  status: BrandVerificationStatus;
  isVatRegistered: boolean;
  vatNumber: string | null;
};

export const toSellerDisclosure = (
  verification: SellerVerification | null,
): SellerDisclosure | null => {
  if (verification?.status !== BrandVerificationStatus.VERIFIED) return null;

  const {
    legalName,
    registeredAddress,
    panNumber,
    isVatRegistered,
    vatNumber,
    complaintContact,
    returnTerms,
  } = verification;
  return {
    legalName,
    registeredAddress,
    panNumber,
    vatNumber: isVatRegistered ? vatNumber : null,
    complaintContact,
    returnTerms,
  };
};

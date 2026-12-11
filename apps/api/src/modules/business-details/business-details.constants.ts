import type { PlatformBusinessDetailField } from "@outfiqe/types";

import { COMPLIANCE_SETTING_KEY_PREFIX } from "#modules/brand-compliance/selling-hold.constants.js";

export const BUSINESS_DETAILS_SETTING_KEY = `${COMPLIANCE_SETTING_KEY_PREFIX}platformBusinessDetails`;

const NAME_MAX_LENGTH = 200;
const REFERENCE_MAX_LENGTH = 100;
const ADDRESS_MAX_LENGTH = 500;
const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 40;

export const BUSINESS_DETAIL_MAX_LENGTHS: Record<PlatformBusinessDetailField, number> = {
  legalName: NAME_MAX_LENGTH,
  registeredAddress: ADDRESS_MAX_LENGTH,
  registrationNumber: REFERENCE_MAX_LENGTH,
  registrationAuthority: NAME_MAX_LENGTH,
  panOrVatNumber: REFERENCE_MAX_LENGTH,
  ecommerceListingNumber: REFERENCE_MAX_LENGTH,
  contactEmail: EMAIL_MAX_LENGTH,
  contactPhone: PHONE_MAX_LENGTH,
  grievanceOfficerName: NAME_MAX_LENGTH,
  grievanceOfficerEmail: EMAIL_MAX_LENGTH,
  grievanceOfficerPhone: PHONE_MAX_LENGTH,
  grievanceOfficerAddress: ADDRESS_MAX_LENGTH,
};

export const BUSINESS_DETAILS_AUDIT_TARGET_TYPE = "platform-setting";

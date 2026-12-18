const BANK_DETAILS_CODE_ERROR_PREFIX = "BANK_DETAILS_CODE_";
export const BANK_DETAILS_CODE_COOLDOWN_ERROR = "BANK_DETAILS_CODE_COOLDOWN";

export const isBankDetailsCodeErrorCode = (code: string | undefined): boolean =>
  code?.startsWith(BANK_DETAILS_CODE_ERROR_PREFIX) === true;

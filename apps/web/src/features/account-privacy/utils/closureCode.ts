const CLOSURE_CODE_ERROR_PREFIX = "CLOSURE_CODE_";
export const CLOSURE_CODE_COOLDOWN_ERROR = "CLOSURE_CODE_COOLDOWN";

export const isClosureCodeErrorCode = (code: string | undefined): boolean =>
  code?.startsWith(CLOSURE_CODE_ERROR_PREFIX) === true;

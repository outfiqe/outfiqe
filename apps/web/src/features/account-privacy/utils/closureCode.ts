export const CLOSURE_CODE_LENGTH = 6;
export const CLOSURE_CODE_COOLDOWN_SECONDS = 60;

const CLOSURE_CODE_ERROR_PREFIX = "CLOSURE_CODE_";
export const CLOSURE_CODE_COOLDOWN_ERROR = "CLOSURE_CODE_COOLDOWN";

export const isClosureCodeErrorCode = (code: string | undefined): boolean =>
  code?.startsWith(CLOSURE_CODE_ERROR_PREFIX) === true;

export const keepOnlyCodeDigits = (typedValue: string): string =>
  typedValue.replace(/\D/g, "").slice(0, CLOSURE_CODE_LENGTH);

export const readRetryAfterSeconds = (details: unknown): number => {
  if (typeof details !== "object" || details === null || !("retryAfterSeconds" in details)) {
    return CLOSURE_CODE_COOLDOWN_SECONDS;
  }
  const { retryAfterSeconds } = details;
  return typeof retryAfterSeconds === "number" && retryAfterSeconds > 0
    ? Math.ceil(retryAfterSeconds)
    : CLOSURE_CODE_COOLDOWN_SECONDS;
};

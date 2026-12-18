export const EMAILED_CODE_LENGTH = 6;
export const EMAILED_CODE_COOLDOWN_SECONDS = 60;

export const keepOnlyCodeDigits = (typedValue: string): string =>
  typedValue.replace(/\D/g, "").slice(0, EMAILED_CODE_LENGTH);

export const readRetryAfterSeconds = (details: unknown): number => {
  if (typeof details !== "object" || details === null || !("retryAfterSeconds" in details)) {
    return EMAILED_CODE_COOLDOWN_SECONDS;
  }
  const { retryAfterSeconds } = details;
  return typeof retryAfterSeconds === "number" && retryAfterSeconds > 0
    ? Math.ceil(retryAfterSeconds)
    : EMAILED_CODE_COOLDOWN_SECONDS;
};

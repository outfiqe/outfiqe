import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { EMAILED_CODE_LENGTH } from "#constants/emailed-code.constants.js";
import type { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";

const DECIMAL_BASE = 10;
const LEADING_ZERO = "0";

export const generateEmailedCode = (): string =>
  randomInt(DECIMAL_BASE ** EMAILED_CODE_LENGTH)
    .toString()
    .padStart(EMAILED_CODE_LENGTH, LEADING_ZERO);

export const hashEmailedCode = (
  purpose: EmailedCodePurpose,
  userId: string,
  code: string,
  secret: string,
): string => createHmac("sha256", secret).update(`${purpose}:${userId}:${code}`).digest("hex");

export const isMatchingEmailedCodeHash = (submittedHash: string, storedHash: string): boolean => {
  const submitted = Buffer.from(submittedHash);
  const stored = Buffer.from(storedHash);
  return submitted.length === stored.length && timingSafeEqual(submitted, stored);
};

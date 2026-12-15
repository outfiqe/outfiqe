import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { CLOSURE_CODE_LENGTH } from "./account-privacy.constants.js";

const DECIMAL_BASE = 10;
const LEADING_ZERO = "0";

export const generateClosureCode = (): string =>
  randomInt(DECIMAL_BASE ** CLOSURE_CODE_LENGTH)
    .toString()
    .padStart(CLOSURE_CODE_LENGTH, LEADING_ZERO);

export const hashClosureCode = (userId: string, code: string, secret: string): string =>
  createHmac("sha256", secret).update(`${userId}:${code}`).digest("hex");

export const isMatchingClosureCodeHash = (submittedHash: string, storedHash: string): boolean => {
  const submitted = Buffer.from(submittedHash);
  const stored = Buffer.from(storedHash);
  return submitted.length === stored.length && timingSafeEqual(submitted, stored);
};

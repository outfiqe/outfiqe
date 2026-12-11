import { createHash, randomBytes } from "node:crypto";

import { CLOSURE_PAYOUT_LINK_TOKEN_BYTES } from "./account-privacy.constants.js";

export const generateClosurePayoutLinkToken = (): string =>
  randomBytes(CLOSURE_PAYOUT_LINK_TOKEN_BYTES).toString("base64url");

export const hashClosurePayoutLinkToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

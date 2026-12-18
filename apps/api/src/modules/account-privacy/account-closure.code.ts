import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { createEmailedCodeStore } from "#lib/emailed-code-store.utils.js";

import { accountPrivacyErrors } from "./account-privacy.errors.js";

const closureCodeStore = createEmailedCodeStore(EmailedCodePurpose.ACCOUNT_CLOSURE, {
  invalid: accountPrivacyErrors.closureCodeInvalid,
  burned: accountPrivacyErrors.closureCodeBurned,
  cooldown: accountPrivacyErrors.closureCodeCooldown,
  unavailable: accountPrivacyErrors.closureCodeUnavailable,
});

export const issueClosureCode = closureCodeStore.issue;
export const withdrawIssuedClosureCode = closureCodeStore.withdrawIssued;
export const assertClosureCodeValid = closureCodeStore.assertValid;
export const discardUsedClosureCode = closureCodeStore.discardUsed;

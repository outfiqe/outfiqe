import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { createEmailedCodeStore } from "#lib/emailed-code-store.utils.js";

import { brandBankAccountErrors } from "./brand-bank-account.errors.js";

export const bankDetailsCodeStore = createEmailedCodeStore(EmailedCodePurpose.BRAND_BANK_DETAILS, {
  invalid: brandBankAccountErrors.codeInvalid,
  burned: brandBankAccountErrors.codeBurned,
  cooldown: brandBankAccountErrors.codeCooldown,
  unavailable: brandBankAccountErrors.codeUnavailable,
});

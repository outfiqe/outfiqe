import { EMAILED_CODE_TTL_SECONDS } from "#constants/emailed-code.constants.js";
import { brandBankDetailsCodeTemplate } from "#email-templates/brand.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";

import { brandBankAccountErrors } from "./brand-bank-account.errors.js";

const SECONDS_PER_MINUTE = 60;
const BANK_DETAILS_CODE_VALID_MINUTES = EMAILED_CODE_TTL_SECONDS / SECONDS_PER_MINUTE;

export const sendBankDetailsCodeEmail = async (email: string, code: string): Promise<void> => {
  const { subject, html } = brandBankDetailsCodeTemplate(code, BANK_DETAILS_CODE_VALID_MINUTES);
  const isDelivered = await sendEmail({
    to: email,
    subject,
    body: `Your Outfiqe bank details code is ${code}. It expires in ${BANK_DETAILS_CODE_VALID_MINUTES} minutes. If you didn't ask to change your bank details, don't share this code, change your password now and contact support.`,
    html,
  });
  if (!isDelivered) {
    logger.error("The bank details code email could not be delivered");
    throw brandBankAccountErrors.codeUnavailable();
  }
};

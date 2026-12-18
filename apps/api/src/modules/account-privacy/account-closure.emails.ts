import { TZDate } from "@date-fns/tz";
import { differenceInSeconds } from "date-fns/differenceInSeconds";
import { format } from "date-fns/format";

import { env } from "#config/env.config.js";
import { EMAILED_CODE_TTL_SECONDS } from "#constants/emailed-code.constants.js";
import { TokenPurpose } from "#constants/enums/auth.enum.js";
import {
  accountClosedTemplate,
  accountClosureCodeTemplate,
  accountClosureRequestDeclinedTemplate,
  accountClosureRequestReceivedTemplate,
  accountReopenedTemplate,
} from "#email-templates/account.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import { signPurposeToken } from "#lib/purpose-token.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import {
  CLOSURE_EMAIL_DATE_FORMAT,
  CLOSURE_EMAIL_TIME_ZONE,
  LOGIN_PATH,
  MIN_REOPEN_TOKEN_LIFETIME_SECONDS,
  PRIVACY_SETTINGS_PATH,
  REOPEN_PATH,
} from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const SECONDS_PER_MINUTE = 60;

type OutgoingEmail = { to: string; subject: string; body: string; html: string };

export const formatReopenDate = (reopenableUntil: Date): string =>
  format(new TZDate(reopenableUntil, CLOSURE_EMAIL_TIME_ZONE), CLOSURE_EMAIL_DATE_FORMAT);

export const buildReopenLink = (
  requestId: string,
  reopenableUntil: Date,
  now: Date = new Date(),
): string => {
  const secondsLeft = Math.max(
    differenceInSeconds(reopenableUntil, now),
    MIN_REOPEN_TOKEN_LIFETIME_SECONDS,
  );
  const reopenToken = signPurposeToken(
    { sub: requestId, purpose: TokenPurpose.ACCOUNT_REOPEN },
    `${secondsLeft}s`,
  );
  return `${env.FRONTEND_URL}${REOPEN_PATH}?token=${reopenToken}`;
};

const sendWithoutBlocking = async (description: string, email: OutgoingEmail): Promise<void> => {
  try {
    const isDelivered = await sendEmail(email);
    if (!isDelivered) logger.error(`The ${description} could not be delivered`);
  } catch (error) {
    logger.error(`The ${description} failed: ${describeError(error)}`);
  }
};

export const sendReopenEmailAfterClosure = async (
  email: string,
  requestId: string,
  reopenableUntil: Date,
): Promise<void> => {
  const reopenUrl = buildReopenLink(requestId, reopenableUntil);
  const lastReopenDate = formatReopenDate(reopenableUntil);
  const { subject, html } = accountClosedTemplate(reopenUrl, lastReopenDate);

  await sendWithoutBlocking(`reopen email for closure request ${requestId}`, {
    to: email,
    subject,
    body: `Your account will be permanently deleted on ${lastReopenDate}. Reopen it before then: ${reopenUrl}`,
    html,
  });
};

export const sendClosureRequestReceivedEmail = async (
  email: string,
  requestId: string,
): Promise<void> => {
  const settingsUrl = `${env.FRONTEND_URL}${PRIVACY_SETTINGS_PATH}`;
  const { subject, html } = accountClosureRequestReceivedTemplate(settingsUrl);

  await sendWithoutBlocking(`received email for closure request ${requestId}`, {
    to: email,
    subject,
    body: `We've received your request to close your account. We'll review it and email you when it's done. You can withdraw it from your account settings while it's pending: ${settingsUrl}`,
    html,
  });
};

export const sendClosureRequestDeclinedEmail = async (
  email: string,
  requestId: string,
  staffNote: string | null,
): Promise<void> => {
  const { subject, html } = accountClosureRequestDeclinedTemplate(staffNote);
  const noteLine = staffNote ? ` Note from our team: ${staffNote}` : "";

  await sendWithoutBlocking(`declined email for closure request ${requestId}`, {
    to: email,
    subject,
    body: `Your account closure request was not completed. Your account is still open.${noteLine}`,
    html,
  });
};

export const sendAccountReopenedEmail = async (email: string, requestId: string): Promise<void> => {
  const signInUrl = `${env.FRONTEND_URL}${LOGIN_PATH}`;
  const { subject, html } = accountReopenedTemplate(signInUrl);

  await sendWithoutBlocking(`reopened email for closure request ${requestId}`, {
    to: email,
    subject,
    body: `Your account was reopened. Sign in: ${signInUrl}. If you didn't do this, change your password now.`,
    html,
  });
};

const CLOSURE_CODE_VALID_MINUTES = EMAILED_CODE_TTL_SECONDS / SECONDS_PER_MINUTE;

export const sendClosureCodeEmail = async (email: string, code: string): Promise<void> => {
  const { subject, html } = accountClosureCodeTemplate(code, CLOSURE_CODE_VALID_MINUTES);
  const isDelivered = await sendEmail({
    to: email,
    subject,
    body: `Your Outfiqe account closure code is ${code}. It expires in ${CLOSURE_CODE_VALID_MINUTES} minutes. If you didn't ask to close your account, don't share this code and change your password now.`,
    html,
  });
  if (!isDelivered) {
    logger.error("The account closure code email could not be delivered");
    throw accountPrivacyErrors.closureCodeUnavailable();
  }
};

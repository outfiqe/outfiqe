import { addDays } from "date-fns/addDays";
import { differenceInSeconds } from "date-fns/differenceInSeconds";
import { format } from "date-fns/format";

import { env } from "#config/env.config.js";
import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { accountReopenReminderTemplate } from "#email-templates/account.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import { signPurposeToken } from "#lib/purpose-token.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { accountClosureRepository } from "./account-closure.repository.js";
import {
  REOPEN_PATH,
  REOPEN_REMINDER_BATCH_SIZE,
  REOPEN_REMINDER_LEAD_DAYS,
} from "./account-privacy.constants.js";

const REMINDER_DATE_FORMAT = "d MMMM yyyy";
const MIN_REOPEN_TOKEN_LIFETIME_SECONDS = 1;

type DueReminder = { id: string; reopenableUntil: Date | null; user: { email: string } };

const buildReopenLink = (requestId: string, reopenableUntil: Date, now: Date): string => {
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

const deliverReminder = async (
  { id, reopenableUntil, user }: DueReminder,
  now: Date,
): Promise<boolean> => {
  if (!reopenableUntil) return false;
  const reopenUrl = buildReopenLink(id, reopenableUntil, now);
  const lastReopenDate = format(reopenableUntil, REMINDER_DATE_FORMAT);
  const { subject, html } = accountReopenReminderTemplate(reopenUrl, lastReopenDate);
  return sendEmail({
    to: user.email,
    subject,
    body: `You can reopen your account until ${lastReopenDate}: ${reopenUrl}`,
    html,
  });
};

const sendReminder = async (due: DueReminder, now: Date): Promise<void> => {
  const isClaimed = await accountClosureRepository.claimReopenReminder(due.id, now);
  if (!isClaimed) return;

  let isDelivered = false;
  try {
    isDelivered = await deliverReminder(due, now);
  } catch (error) {
    logger.error(`Reopen reminder failed for closure request ${due.id}: ${describeError(error)}`);
  }
  if (!isDelivered) await accountClosureRepository.releaseReopenReminder(due.id, now);
};

export const accountClosureReminderService = {
  async sendDueReminders(now: Date = new Date()): Promise<void> {
    const dueReminders = await accountClosureRepository.listDueForReopenReminder({
      now,
      windowEnd: addDays(now, REOPEN_REMINDER_LEAD_DAYS),
      take: REOPEN_REMINDER_BATCH_SIZE,
    });
    for (const due of dueReminders) await sendReminder(due, now);
  },
};

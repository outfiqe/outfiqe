import { addDays } from "date-fns/addDays";

import { accountReopenReminderTemplate } from "#email-templates/account.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { buildReopenLink, formatReopenDate } from "./account-closure.emails.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import {
  REOPEN_REMINDER_BATCH_SIZE,
  REOPEN_REMINDER_LEAD_DAYS,
} from "./account-privacy.constants.js";

type DueReminder = { id: string; reopenableUntil: Date | null; user: { email: string } };

const deliverReminder = async (
  { id, reopenableUntil, user }: DueReminder,
  now: Date,
): Promise<boolean> => {
  if (!reopenableUntil) return false;
  const reopenUrl = buildReopenLink(id, reopenableUntil, now);
  const lastReopenDate = formatReopenDate(reopenableUntil);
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

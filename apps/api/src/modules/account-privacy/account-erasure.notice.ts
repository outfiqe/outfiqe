import { env } from "#config/env.config.js";
import { accountErasureCompleteTemplate } from "#email-templates/account.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { accountErasureRepository } from "./account-erasure.repository.js";
import {
  CLOSED_ACCOUNT_CONTACT_PURPOSE,
  ERASURE_NOTICE_BATCH_SIZE,
  ERASURE_NOTICE_MAX_ATTEMPTS,
} from "./account-privacy.constants.js";
import { resolveClosedAccountEmail } from "./closed-account-contact.js";

type NoticeOutcome = "DELIVERED" | "FAILED" | "NO_ADDRESS";

type DueNotice = {
  id: string;
  userId: string;
  payoutBankAccountId: string | null;
  payoutSettledAt: Date | null;
};

const alertOperationsAboutUnsentNotice = (closureRequestId: string): void => {
  logger.error(
    `Erasure confirmation for closure request ${closureRequestId} failed ${ERASURE_NOTICE_MAX_ATTEMPTS} times and will not be retried`,
  );
  void sendEmail({
    to: env.OPS_NOTIFICATION_EMAIL,
    subject: "An erasure confirmation email could not be sent",
    body: `The erasure confirmation for closure request ${closureRequestId} failed ${ERASURE_NOTICE_MAX_ATTEMPTS} times and will not be retried automatically.`,
    html: `<p>The erasure confirmation for closure request <code>${closureRequestId}</code> failed ${ERASURE_NOTICE_MAX_ATTEMPTS} times and will not be retried automatically.</p>`,
  });
};

const deliverNotice = async ({
  userId,
  payoutBankAccountId,
  payoutSettledAt,
}: DueNotice): Promise<NoticeOutcome> => {
  const email = await resolveClosedAccountEmail(
    userId,
    CLOSED_ACCOUNT_CONTACT_PURPOSE.ERASURE_CONFIRMATION,
  );
  if (!email) return "NO_ADDRESS";

  const hasOutstandingPayout = payoutBankAccountId !== null && payoutSettledAt === null;
  const { subject, html } = accountErasureCompleteTemplate(hasOutstandingPayout);
  const isDelivered = await sendEmail({
    to: email,
    subject,
    body: "Your Outfiqe account has been erased. Records the law requires us to keep are retained.",
    html,
  });
  return isDelivered ? "DELIVERED" : "FAILED";
};

const sendNotice = async (due: DueNotice, now: Date): Promise<void> => {
  const isClaimed = await accountErasureRepository.claimNotice(due.id, now);
  if (!isClaimed) return;

  let outcome: NoticeOutcome = "FAILED";
  try {
    outcome = await deliverNotice(due);
  } catch (error) {
    logger.error(
      `Erasure confirmation failed for closure request ${due.id}: ${describeError(error)}`,
    );
  }
  if (outcome !== "FAILED") return;

  const attempts = await accountErasureRepository.releaseNotice(due.id, now);
  if (attempts >= ERASURE_NOTICE_MAX_ATTEMPTS) alertOperationsAboutUnsentNotice(due.id);
};

export const sendDueErasureNotices = async (now: Date = new Date()): Promise<void> => {
  const dueNotices = await accountErasureRepository.listNoticeDue({
    take: ERASURE_NOTICE_BATCH_SIZE,
  });
  for (const due of dueNotices) {
    try {
      await sendNotice(due, now);
    } catch (error) {
      logger.error(`Erasure confirmation sweep failed for ${due.id}: ${describeError(error)}`);
    }
  }
};

import {
  accountClosurePayoutCreatedTemplate,
  accountClosurePayoutPaidTemplate,
  accountClosurePayoutRejectedTemplate,
} from "#email-templates/account.templates.js";
import { ClosurePayoutNoticeOutcome } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { accountClosureRepository } from "./account-closure.repository.js";
import {
  CLOSED_ACCOUNT_CONTACT_PURPOSE,
  CLOSURE_PAYOUT_LINK_VALIDITY_DAYS,
} from "./account-privacy.constants.js";
import { resolveClosedAccountEmail } from "./closed-account-contact.js";
import {
  buildClosurePayoutDetailsUrl,
  issueClosurePayoutDetailLink,
  revokeUndeliveredClosurePayoutLink,
} from "./closure-payout-link.service.js";
import { closurePayoutNoticeRepository } from "./closure-payout-notice.repository.js";

export type ClosurePayoutNoticeRequest = {
  id: string;
  creatorId: string | null;
  bankAccountId: string | null;
  amount: number;
};

type DeliveryResult = "DELIVERED" | "FAILED" | "SKIPPED";

type PayoutEmail = { subject: string; html: string; body: string };

const deliverEmail = async (recipient: string, email: PayoutEmail): Promise<DeliveryResult> => {
  const isDelivered = await sendEmail({ to: recipient, ...email });
  return isDelivered ? "DELIVERED" : "FAILED";
};

const issueDetailsUrl = async (
  userId: string,
): Promise<{ detailsUrl: string; closureRequestId: string } | null> => {
  const closure = await accountClosureRepository.findAwaitingNewPayoutDetails({ userId });
  if (!closure) return null;

  const { token } = await issueClosurePayoutDetailLink(closure.id, { kind: "SYSTEM" });
  return { detailsUrl: buildClosurePayoutDetailsUrl(token), closureRequestId: closure.id };
};

const deliverRejectedNotice = async (
  userId: string,
  recipient: string,
  amount: number,
  accountNumberLast4: string,
): Promise<DeliveryResult> => {
  const issued = await issueDetailsUrl(userId);
  const { subject, html } = accountClosurePayoutRejectedTemplate({
    amount,
    accountNumberLast4,
    detailsUrl: issued?.detailsUrl ?? null,
    linkValidityDays: CLOSURE_PAYOUT_LINK_VALIDITY_DAYS,
  });
  const result = await deliverEmail(recipient, {
    subject,
    html,
    body: `Your payout of Rs. ${amount.toLocaleString()} could not be completed.${issued ? ` Send new bank details: ${issued.detailsUrl}` : ""}`,
  });
  if (result === "FAILED" && issued)
    await revokeUndeliveredClosurePayoutLink(issued.closureRequestId);
  return result;
};

const composeNotice = async (
  outcome: ClosurePayoutNoticeOutcome,
  { creatorId, bankAccountId, amount }: ClosurePayoutNoticeRequest,
  recipient: string,
): Promise<DeliveryResult> => {
  const accountNumberLast4 = bankAccountId
    ? await closurePayoutNoticeRepository.findBankAccountLast4(bankAccountId)
    : null;
  if (!creatorId || !accountNumberLast4) return "SKIPPED";

  const notice = { amount, accountNumberLast4 };
  switch (outcome) {
    case ClosurePayoutNoticeOutcome.CREATED: {
      const { subject, html } = accountClosurePayoutCreatedTemplate(notice);
      return deliverEmail(recipient, {
        subject,
        html,
        body: `A payout of Rs. ${amount.toLocaleString()} to the account ending ${accountNumberLast4} is being processed.`,
      });
    }
    case ClosurePayoutNoticeOutcome.PAID: {
      const { subject, html } = accountClosurePayoutPaidTemplate(notice);
      return deliverEmail(recipient, {
        subject,
        html,
        body: `Your payout of Rs. ${amount.toLocaleString()} to the account ending ${accountNumberLast4} has been paid.`,
      });
    }
    case ClosurePayoutNoticeOutcome.REJECTED:
      return deliverRejectedNotice(creatorId, recipient, amount, accountNumberLast4);
    default: {
      const unhandledOutcome: never = outcome;
      throw new Error(`Unhandled closure payout notice outcome: ${unhandledOutcome}`);
    }
  }
};

const sendNoticeOnce = async (
  request: ClosurePayoutNoticeRequest,
  outcome: ClosurePayoutNoticeOutcome,
): Promise<void> => {
  const { id, creatorId } = request;
  if (!creatorId) return;

  let isClaimed = false;
  let result: DeliveryResult = "FAILED";
  try {
    isClaimed = await closurePayoutNoticeRepository.claim(id, outcome);
    if (!isClaimed) return;

    const recipient = await resolveClosedAccountEmail(
      creatorId,
      CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_PAYOUT_NOTICE,
    );
    result = recipient ? await composeNotice(outcome, request, recipient) : "SKIPPED";
  } catch (error) {
    logger.error(
      `Closure payout ${outcome} notice for request ${id} failed: ${describeError(error)}`,
    );
  }
  if (!isClaimed || result !== "FAILED") return;

  try {
    await closurePayoutNoticeRepository.release(id, outcome);
  } catch (error) {
    logger.error(
      `Closure payout ${outcome} notice for request ${id} could not be released: ${describeError(error)}`,
    );
  }
};

export const closurePayoutNoticeService = {
  notifyCreated: (request: ClosurePayoutNoticeRequest): Promise<void> =>
    sendNoticeOnce(request, ClosurePayoutNoticeOutcome.CREATED),

  notifyPaid: (request: ClosurePayoutNoticeRequest): Promise<void> =>
    sendNoticeOnce(request, ClosurePayoutNoticeOutcome.PAID),

  notifyRejected: (request: ClosurePayoutNoticeRequest): Promise<void> =>
    sendNoticeOnce(request, ClosurePayoutNoticeOutcome.REJECTED),
};

import { addDays } from "date-fns/addDays";

import { env } from "#config/env.config.js";
import { prisma } from "#db/prisma.js";
import { accountClosurePayoutDetailsLinkTemplate } from "#email-templates/account.templates.js";
import { BankQrCheckStatus } from "#generated/prisma/enums.js";
import { encryptAccountNumber, lastFourDigits } from "#lib/account-number-encryption.utils.js";
import { sendEmail } from "#lib/email.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { bankAccountRepository } from "#modules/bank-accounts/bank-account.repository.js";
import { nepalBankService } from "#modules/nepal-banks/nepal-bank.service.js";
import {
  PLATFORM_AUDIT_ACTION,
  PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
} from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { accountClosureRepository } from "./account-closure.repository.js";
import {
  CLOSED_ACCOUNT_CONTACT_PURPOSE,
  CLOSURE_AUDIT_TARGET_TYPE,
  CLOSURE_PAYOUT_LINK_PATH,
  CLOSURE_PAYOUT_LINK_REPLACED_REASON,
  CLOSURE_PAYOUT_LINK_UNDELIVERED_REASON,
  CLOSURE_PAYOUT_LINK_VALIDITY_DAYS,
} from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import type { SubmitClosurePayoutDetailsBody } from "./account-privacy.schemas.js";
import { resolveClosedAccountEmail } from "./closed-account-contact.js";
import { closurePayoutLinkRepository } from "./closure-payout-link.repository.js";
import {
  generateClosurePayoutLinkToken,
  hashClosurePayoutLinkToken,
} from "./closure-payout-link.token.js";

export type ClosurePayoutLinkActor = { kind: "SYSTEM" } | { kind: "STAFF"; userId: string };

export type IssuedClosurePayoutLink = {
  token: string;
  expiresAt: Date;
  closedAccountUserId: string;
};

const NO_STAFF_ACTOR_ID = null;

const toActorUserId = (actor: ClosurePayoutLinkActor): string =>
  actor.kind === "STAFF" ? actor.userId : PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID;

const toStoredActorId = (actor: ClosurePayoutLinkActor): string | null =>
  actor.kind === "STAFF" ? actor.userId : NO_STAFF_ACTOR_ID;

export const buildClosurePayoutDetailsUrl = (token: string): string =>
  `${env.FRONTEND_URL}${CLOSURE_PAYOUT_LINK_PATH}?token=${token}`;

const auditLinkEvent = (
  actorUserId: string,
  action: string,
  summary: string,
  closureRequestId: string,
  ipAddress: string | null,
  metadata: Record<string, unknown> = {},
): Promise<void> =>
  platformAudit.record({
    actorUserId,
    action,
    summary,
    targetType: CLOSURE_AUDIT_TARGET_TYPE,
    targetId: closureRequestId,
    ipAddress,
    metadata,
  });

export const issueClosurePayoutDetailLink = async (
  closureRequestId: string,
  issuedBy: ClosurePayoutLinkActor,
  ipAddress: string | null = null,
): Promise<IssuedClosurePayoutLink> => {
  const token = generateClosurePayoutLinkToken();
  const now = new Date();
  const expiresAt = addDays(now, CLOSURE_PAYOUT_LINK_VALIDITY_DAYS);

  let closedAccountUserId: string;
  try {
    closedAccountUserId = await prisma.$transaction(async (tx) => {
      const closure = await accountClosureRepository.findAwaitingNewPayoutDetails(
        { id: closureRequestId },
        tx,
      );
      if (!closure) throw accountPrivacyErrors.closurePayoutLinkNotAllowed();

      await closurePayoutLinkRepository.revokeActiveForClosure(
        closureRequestId,
        { revokedAt: now, revokedById: null, reason: CLOSURE_PAYOUT_LINK_REPLACED_REASON },
        tx,
      );
      await closurePayoutLinkRepository.create(
        {
          closureRequestId,
          tokenHash: hashClosurePayoutLinkToken(token),
          expiresAt,
          createdById: toStoredActorId(issuedBy),
        },
        tx,
      );
      return closure.userId;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw accountPrivacyErrors.closureConflict();
    throw error;
  }

  await auditLinkEvent(
    toActorUserId(issuedBy),
    PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_ISSUED,
    `Issued a bank details link for closure request ${closureRequestId}`,
    closureRequestId,
    ipAddress,
    { issuedBy: issuedBy.kind, expiresAt: expiresAt.toISOString() },
  );
  return { token, expiresAt, closedAccountUserId };
};

export const revokeClosurePayoutDetailLink = async (
  closureRequestId: string,
  revokedBy: ClosurePayoutLinkActor,
  reason: string,
  ipAddress: string | null = null,
): Promise<void> => {
  const wasRevoked = await closurePayoutLinkRepository.revokeActiveForClosure(closureRequestId, {
    revokedAt: new Date(),
    revokedById: toStoredActorId(revokedBy),
    reason,
  });
  if (!wasRevoked) throw accountPrivacyErrors.closurePayoutLinkNotFound();

  await auditLinkEvent(
    toActorUserId(revokedBy),
    PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_REVOKED,
    `Revoked the bank details link for closure request ${closureRequestId}`,
    closureRequestId,
    ipAddress,
    { reason },
  );
};

export const revokeUndeliveredClosurePayoutLink = async (
  closureRequestId: string,
): Promise<void> => {
  await closurePayoutLinkRepository.revokeActiveForClosure(closureRequestId, {
    revokedAt: new Date(),
    revokedById: null,
    reason: CLOSURE_PAYOUT_LINK_UNDELIVERED_REASON,
  });
};

export const issueAndEmailClosurePayoutDetailLink = async (
  closureRequestId: string,
  issuedBy: ClosurePayoutLinkActor,
  ipAddress: string | null,
): Promise<void> => {
  const { token, closedAccountUserId } = await issueClosurePayoutDetailLink(
    closureRequestId,
    issuedBy,
    ipAddress,
  );
  const recipient = await resolveClosedAccountEmail(
    closedAccountUserId,
    CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_PAYOUT_NOTICE,
  );
  const detailsUrl = buildClosurePayoutDetailsUrl(token);
  const { subject, html } = accountClosurePayoutDetailsLinkTemplate(
    detailsUrl,
    CLOSURE_PAYOUT_LINK_VALIDITY_DAYS,
  );
  const isDelivered =
    recipient !== null &&
    (await sendEmail({
      to: recipient,
      subject,
      body: `Send us new bank details for your payout: ${detailsUrl}`,
      html,
    }));
  if (isDelivered) return;

  await revokeUndeliveredClosurePayoutLink(closureRequestId);
  throw accountPrivacyErrors.closurePayoutLinkEmailFailed();
};

const recordRejectedAttempt = async (
  tokenHash: string,
  ipAddress: string | null,
): Promise<void> => {
  const attemptedLink = await closurePayoutLinkRepository.recordFailedAttempt(tokenHash);
  if (!attemptedLink) return;

  const { closureRequestId, failedAttempts } = attemptedLink;
  await auditLinkEvent(
    PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
    PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_ATTEMPT_REJECTED,
    `Rejected an attempt to use the bank details link of closure request ${closureRequestId}`,
    closureRequestId,
    ipAddress,
    { failedAttempts },
  );
};

export const verifyClosurePayoutDetailLink = async (
  token: string,
  ipAddress: string | null,
): Promise<void> => {
  const tokenHash = hashClosurePayoutLinkToken(token);
  const link = await closurePayoutLinkRepository.findUsable(tokenHash, new Date());
  if (!link) {
    await recordRejectedAttempt(tokenHash, ipAddress);
    throw accountPrivacyErrors.closurePayoutLinkInvalid();
  }

  await auditLinkEvent(
    PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
    PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_OPENED,
    `Opened the bank details link of closure request ${link.closureRequestId}`,
    link.closureRequestId,
    ipAddress,
  );
};

const NOT_IN_DEFAULT_LIST = false;

const isInvalidLinkError = (error: unknown): boolean =>
  error instanceof AppError && error.code === accountPrivacyErrors.closurePayoutLinkInvalid().code;

const saveSubmittedAccount = (
  tokenHash: string,
  details: Omit<SubmitClosurePayoutDetailsBody, "token">,
): Promise<{ closureRequestId: string; accountNumberLast4: string }> =>
  prisma.$transaction(async (tx) => {
    const link = await closurePayoutLinkRepository.markUsed(tokenHash, new Date(), tx);
    if (!link) throw accountPrivacyErrors.closurePayoutLinkInvalid();

    const closure = await accountClosureRepository.findAwaitingNewPayoutDetails(
      { id: link.closureRequestId },
      tx,
    );
    if (!closure) throw accountPrivacyErrors.closurePayoutLinkInvalid();

    const accountNumberLast4 = lastFourDigits(details.accountNumber);
    const bankAccount = await bankAccountRepository.create(
      {
        userId: closure.userId,
        bankId: details.bankId,
        accountName: details.accountName,
        accountNumberCiphertext: encryptAccountNumber(details.accountNumber),
        accountNumberLast4,
        branchName: details.branchName,
        qrCodeImageUrl: null,
        isDefault: NOT_IN_DEFAULT_LIST,
        qrCheckStatus: BankQrCheckStatus.NOT_CHECKED,
        qrCheckReason: null,
        qrCheckedAt: null,
        isVerified: false,
        verifiedAt: null,
        verificationMethod: null,
      },
      tx,
    );
    const isPayoutAccountReplaced = await accountClosureRepository.replacePayoutAccountWhileBlocked(
      closure.id,
      bankAccount.id,
      tx,
    );
    if (!isPayoutAccountReplaced) throw accountPrivacyErrors.closurePayoutLinkInvalid();

    return { closureRequestId: closure.id, accountNumberLast4 };
  });

export const submitClosurePayoutDetails = async (
  { token, ...details }: SubmitClosurePayoutDetailsBody,
  ipAddress: string | null,
): Promise<void> => {
  const tokenHash = hashClosurePayoutLinkToken(token);
  await nepalBankService.requireActiveBank(details.bankId);

  let saved: { closureRequestId: string; accountNumberLast4: string };
  try {
    saved = await saveSubmittedAccount(tokenHash, details);
  } catch (error) {
    if (isInvalidLinkError(error)) await recordRejectedAttempt(tokenHash, ipAddress);
    throw error;
  }

  await auditLinkEvent(
    PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
    PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_USED,
    `Received new bank details through the link of closure request ${saved.closureRequestId}`,
    saved.closureRequestId,
    ipAddress,
    { accountNumberLast4: saved.accountNumberLast4 },
  );
};

import { prisma } from "#db/prisma.js";
import logger from "#lib/winston.utils.js";
import {
  PLATFORM_AUDIT_ACTION,
  PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
} from "#modules/platform-audit/platform-audit.constants.js";
import { platformAuditRepository } from "#modules/platform-audit/platform-audit.repository.js";

import { buildErasedEmail } from "./account-erasure.identity.js";
import {
  CLOSED_ACCOUNT_CONTACT_PURPOSE,
  type ClosedAccountContactPurpose,
  IDENTITY_RECORD_AUDIT_TARGET_TYPE,
} from "./account-privacy.constants.js";

const describeContactPurpose = (purpose: ClosedAccountContactPurpose): string => {
  switch (purpose) {
    case CLOSED_ACCOUNT_CONTACT_PURPOSE.ERASURE_CONFIRMATION:
      return "the erasure confirmation";
    case CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_PAYOUT_NOTICE:
      return "a closure payout notice";
    case CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_FINANCIAL_NOTICE:
      return "a closure financial notice";
    default: {
      const unhandledPurpose: never = purpose;
      throw new Error(`Unhandled closed account contact purpose: ${unhandledPurpose}`);
    }
  }
};

export const resolveClosedAccountEmail = async (
  userId: string,
  purpose: ClosedAccountContactPurpose,
): Promise<string | null> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) {
    logger.warn(`No account found to contact for ${purpose} (user ${userId})`);
    return null;
  }
  if (user.email !== buildErasedEmail(userId)) return user.email;

  const identity = await prisma.closedAccountIdentity.findUnique({
    where: { userId },
    select: { email: true },
  });
  if (!identity) {
    logger.warn(`No retained contact address for ${purpose} (user ${userId}); notice skipped`);
    return null;
  }

  await platformAuditRepository.insert({
    actorUserId: PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID,
    action: PLATFORM_AUDIT_ACTION.CLOSED_ACCOUNT_CONTACT_USED,
    summary: `Used the retained contact address of user ${userId} for ${describeContactPurpose(purpose)}`,
    targetType: IDENTITY_RECORD_AUDIT_TARGET_TYPE,
    targetId: userId,
    metadata: { userId, purpose },
  });
  return identity.email;
};

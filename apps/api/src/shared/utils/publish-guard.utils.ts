import { HTTP_STATUS } from "#constants/http.constants.js";
import { AccountStatus, UserRole } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { policyAcceptanceService } from "#modules/policies/acceptance.service.js";
import { POLICY_AUDIENCE, type PolicyAudience } from "#modules/policies/policy.constants.js";
import { policyErrors } from "#modules/policies/policy.errors.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { isApprovedCreator } from "./creator-guard.utils.js";

export type Publisher = {
  user: UserRecord;
  isApprovedMuse: boolean;
};

const MEMBER_AGREEMENT_AUDIENCES: readonly PolicyAudience[] = [
  POLICY_AUDIENCE.USER,
  POLICY_AUDIENCE.COMMUNITY,
];
const MUSE_AGREEMENT_AUDIENCES: readonly PolicyAudience[] = [
  ...MEMBER_AGREEMENT_AUDIENCES,
  POLICY_AUDIENCE.CREATOR,
];

export const publishErrors = {
  onlyShoppersCanPost: () =>
    new AppError(
      "ONLY_SHOPPERS_CAN_POST",
      "Only shopper accounts can post looks.",
      HTTP_STATUS.FORBIDDEN,
    ),
  accountNotActive: () =>
    new AppError(
      "ACCOUNT_NOT_ACTIVE",
      "Your account can't post looks right now.",
      HTTP_STATUS.FORBIDDEN,
    ),
  emailNotVerified: () =>
    new AppError(
      "EMAIL_NOT_VERIFIED",
      "Verify your email address to post a look.",
      HTTP_STATUS.FORBIDDEN,
    ),
  postingRestricted: (restrictedUntil: Date) =>
    new AppError(
      "POSTING_RESTRICTED",
      "Posting is paused on your account for now.",
      HTTP_STATUS.FORBIDDEN,
      { restrictedUntil: restrictedUntil.toISOString() },
    ),
};

export const requireCanPublish = async (userId: string, now = new Date()): Promise<Publisher> => {
  const user = await userRepository.findById(userId);
  if (!user) throw publishErrors.accountNotActive();
  if (user.role !== UserRole.CUSTOMER) throw publishErrors.onlyShoppersCanPost();
  if (user.accountStatus !== AccountStatus.ACTIVE) throw publishErrors.accountNotActive();
  if (!user.emailVerified) throw publishErrors.emailNotVerified();
  const { postingRestrictedUntil } = user;
  if (postingRestrictedUntil && postingRestrictedUntil.getTime() > now.getTime()) {
    throw publishErrors.postingRestricted(postingRestrictedUntil);
  }

  const isApprovedMuse = isApprovedCreator(user);
  const pendingDocuments = await policyAcceptanceService.listPendingDocuments(
    { userId, role: user.role },
    isApprovedMuse ? MUSE_AGREEMENT_AUDIENCES : MEMBER_AGREEMENT_AUDIENCES,
  );
  if (pendingDocuments.length > 0) {
    throw policyErrors.agreementRequired(pendingDocuments, HTTP_STATUS.FORBIDDEN);
  }

  return { user, isApprovedMuse };
};

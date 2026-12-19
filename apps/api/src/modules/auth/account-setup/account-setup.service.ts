import { prisma } from "#db/prisma.js";
import { PolicyAcceptanceSource } from "#generated/prisma/enums.js";
import { uniqueConstraintTargetIncludes } from "#lib/prisma.utils.js";
import { policyAcceptanceService } from "#modules/policies/acceptance.service.js";
import { SHOPPER_SIGNUP_AUDIENCES } from "#modules/policies/policy.constants.js";
import type { AcceptanceRequestContext } from "#modules/policies/policy.types.js";
import { userErrors } from "#modules/users/user.errors.js";
import { userRepository } from "#modules/users/user.repository.js";
import { userService } from "#modules/users/user.service.js";

import { authErrors } from "../auth.errors.js";
import { isAccountSetupRequired, signAccessToken } from "../auth.tokens.js";
import type { AuthUser, BrandAuthUser } from "../auth.types.js";
import { authSessionService } from "../session/session.service.js";

type AccountSetupInput = {
  userId: string;
  name: string;
  handle: string;
  acceptedPolicyVersionIds: string[];
  requestContext: AcceptanceRequestContext;
};

const HANDLE_COLUMN_NAME = "handle";

export const authAccountSetupService = {
  async completeAccountSetup({
    userId,
    name,
    handle,
    acceptedPolicyVersionIds,
    requestContext,
  }: AccountSetupInput): Promise<{ accessToken: string; user: AuthUser | BrandAuthUser }> {
    const user = await userRepository.findById(userId);
    if (!user) throw authErrors.invalidToken();
    if (!(await isAccountSetupRequired(user))) throw authErrors.accountSetupAlreadyComplete();

    const versionIds = await policyAcceptanceService.assertUserAgreementsAccepted(
      acceptedPolicyVersionIds,
      SHOPPER_SIGNUP_AUDIENCES,
    );
    await userService.assertHandleAvailable(handle, userId);

    try {
      await prisma.$transaction(async (tx) => {
        await userRepository.updateProfile(userId, { name, handle }, tx);
        await policyAcceptanceService.recordAccountCreation(
          { ...requestContext, userId, versionIds, source: PolicyAcceptanceSource.SOCIAL_SIGN_IN },
          tx,
        );
      });
    } catch (error) {
      if (uniqueConstraintTargetIncludes(error, HANDLE_COLUMN_NAME)) throw userErrors.handleTaken();
      throw error;
    }

    return {
      accessToken: await signAccessToken(user),
      user: await authSessionService.getCurrentUser(userId),
    };
  },
};

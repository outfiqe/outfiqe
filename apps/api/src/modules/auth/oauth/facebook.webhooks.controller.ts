import type { Request, Response } from "express";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { OAuthProvider } from "#generated/prisma/enums.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { accountClosureService } from "#modules/account-privacy/account-closure.service.js";

import { parseFacebookSignedRequest } from "./facebook.webhooks.utils.js";
import { oauthRepository } from "./oauth.repository.js";

const parseSignedRequestFromBody = (req: Request): { userId: string } => {
  const signedRequest =
    typeof req.body?.signed_request === "string" ? req.body.signed_request : undefined;
  const parsed = signedRequest ? parseFacebookSignedRequest(signedRequest) : null;

  if (!parsed) {
    throw new AppError(
      "INVALID_SIGNED_REQUEST",
      "Invalid signed request.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  return parsed;
};

const revokeFacebookIdentityIfPresent = async (providerUserId: string): Promise<string | null> => {
  const identity = await oauthRepository.findByProviderIdentity(
    OAuthProvider.FACEBOOK,
    providerUserId,
  );
  if (identity && !identity.revokedAt) {
    await oauthRepository.revokeOAuthIdentity(identity.id);
  }
  return identity?.userId ?? null;
};

export const facebookWebhooksController = {
  async deauthorize(req: Request, res: Response) {
    const { userId } = parseSignedRequestFromBody(req);
    await revokeFacebookIdentityIfPresent(userId);

    res.status(HTTP_STATUS.OK).json({ success: true });
  },

  async dataDeletion(req: Request, res: Response) {
    const { userId } = parseSignedRequestFromBody(req);
    const accountUserId = await revokeFacebookIdentityIfPresent(userId);
    const confirmationCode = accountUserId
      ? await accountClosureService.requestFromFacebook(accountUserId)
      : generateOpaqueToken();

    res.status(HTTP_STATUS.OK).json({
      url: env.FRONTEND_URL,
      confirmation_code: confirmationCode,
    });
  },
};

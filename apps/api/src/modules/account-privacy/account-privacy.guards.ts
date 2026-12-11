import type { NextFunction, Request, Response } from "express";

import { requireAuthPrincipal } from "#middlewares/require-auth.js";

import { accountPrivacyErrors } from "./account-privacy.errors.js";

export const requireAccountHolder = (_req: Request, res: Response, next: NextFunction): void => {
  if (requireAuthPrincipal(res).impersonation) {
    next(accountPrivacyErrors.unavailableWhileImpersonating());
    return;
  }
  next();
};

import { HTTP_STATUS } from "#constants/http.constants.js";

import { AppError } from "./error-handler.js";

type AllowedAccountSetupRoute = { method: string; path: RegExp };

const ALLOWED_WHILE_ACCOUNT_SETUP_REQUIRED: readonly AllowedAccountSetupRoute[] = [
  { method: "GET", path: /^\/api\/auth\/me$/ },
  { method: "POST", path: /^\/api\/auth\/account-setup$/ },
  { method: "GET", path: /^\/api\/policies\/me\/(status|acceptances)$/ },
  { method: "POST", path: /^\/api\/policies\/me\/acceptances$/ },
  { method: "GET", path: /^\/api\/users\/handle-availability$/ },
  { method: "GET", path: /^\/api\/account\/(data-export|closure-options|closure-request)$/ },
  { method: "POST", path: /^\/api\/account\/(closure-code|closure-request)$/ },
  { method: "DELETE", path: /^\/api\/account\/closure-request$/ },
];

export const isBlockedByAccountSetup = (
  accountSetupRequired: boolean | undefined,
  method: string,
  path: string,
): boolean =>
  accountSetupRequired === true &&
  !ALLOWED_WHILE_ACCOUNT_SETUP_REQUIRED.some(
    (route) => route.method === method && route.path.test(path),
  );

export const accountSetupRequiredError = () =>
  new AppError(
    "ACCOUNT_SETUP_REQUIRED",
    "Please finish setting up your account to continue.",
    HTTP_STATUS.FORBIDDEN,
  );

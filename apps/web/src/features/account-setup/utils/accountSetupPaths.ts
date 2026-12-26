import { getSafeRedirect } from "@/features/auth/utils/safeRedirect";

import {
  ACCOUNT_SETUP_FALLBACK_DESTINATION,
  ACCOUNT_SETUP_NEXT_PARAM,
  ACCOUNT_SETUP_PATH,
  PATHS_AVAILABLE_DURING_ACCOUNT_SETUP,
} from "../constants/accountSetup";

const isPathOrChildOf = (pathname: string, basePath: string): boolean =>
  pathname === basePath || pathname.startsWith(`${basePath}/`);

export const isAvailableDuringAccountSetup = (pathname: string): boolean =>
  PATHS_AVAILABLE_DURING_ACCOUNT_SETUP.some((basePath) => isPathOrChildOf(pathname, basePath));

export const buildAccountSetupPath = (returnPath: string): string => {
  const safeReturnPath = getSafeRedirect(returnPath);
  if (!safeReturnPath || isPathOrChildOf(safeReturnPath, ACCOUNT_SETUP_PATH)) {
    return ACCOUNT_SETUP_PATH;
  }
  return `${ACCOUNT_SETUP_PATH}?${ACCOUNT_SETUP_NEXT_PARAM}=${encodeURIComponent(safeReturnPath)}`;
};

export const resolveAccountSetupDestination = (
  requestedNext: string | null | undefined,
): string => {
  const safeNext = getSafeRedirect(requestedNext);
  if (!safeNext || isPathOrChildOf(safeNext, ACCOUNT_SETUP_PATH)) {
    return ACCOUNT_SETUP_FALLBACK_DESTINATION;
  }
  return safeNext;
};

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const brandErrors = {
  brandNotFound: () =>
    new AppError("BRAND_NOT_FOUND", "No brand is linked to this account.", HTTP_STATUS.NOT_FOUND),
  permissionDenied: () =>
    new AppError(
      "BRAND_PERMISSION_DENIED",
      "You don't have permission to do this for this brand.",
      HTTP_STATUS.FORBIDDEN,
    ),
  selfDealing: () =>
    new AppError(
      "BRAND_SELF_DEALING",
      "You can't act on your own order, tag or offer through a brand.",
      HTTP_STATUS.FORBIDDEN,
    ),
  staffOwnBrandPurchase: () =>
    new AppError(
      "STAFF_OWN_BRAND_PURCHASE",
      "You can't buy from a brand you work for.",
      HTTP_STATUS.FORBIDDEN,
    ),
  staffOwnBrandSwap: () =>
    new AppError(
      "STAFF_OWN_BRAND_SWAP",
      "You can't swap in items from a brand you work for.",
      HTTP_STATUS.FORBIDDEN,
    ),
  workspaceExists: () =>
    new AppError(
      "BRAND_WORKSPACE_EXISTS",
      "This brand already has a workspace.",
      HTTP_STATUS.CONFLICT,
    ),
  workspaceSubdomainTaken: () =>
    new AppError(
      "BRAND_WORKSPACE_SUBDOMAIN_TAKEN",
      "We couldn't reserve an address for your workspace. Please try again.",
      HTTP_STATUS.CONFLICT,
    ),
};

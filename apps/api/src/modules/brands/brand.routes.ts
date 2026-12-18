import { Router } from "express";

import { UserRole } from "#generated/prisma/enums.js";
import { optionalAuth } from "#middlewares/optional-auth.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { getAuthPrincipal } from "#middlewares/require-auth.js";
import { requireRole } from "#middlewares/require-role.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";
import { listBrandProductsQuerySchema } from "#modules/products/product.schemas.js";

import {
  BRAND_WORKSPACE_CREATE_RATE_LIMIT_MAX_REQUESTS,
  BRAND_WORKSPACE_CREATE_RATE_LIMIT_WINDOW_MS,
} from "./brand.constants.js";
import { brandController } from "./brand.controller.js";
import {
  brandIdParamSchema,
  listBrandsQuerySchema,
  updateBrandProfileSchema,
} from "./brand.schemas.js";

const createBrandWorkspaceRateLimit = rateLimit({
  namespace: "brand-workspace-create",
  windowMs: BRAND_WORKSPACE_CREATE_RATE_LIMIT_WINDOW_MS,
  max: BRAND_WORKSPACE_CREATE_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many attempts to set up your workspace. Please try again later.",
});

export const brandRoutes = Router();

brandRoutes.get(
  "/",
  optionalAuth,
  validate({ query: listBrandsQuerySchema }),
  brandController.listPublic,
);

brandRoutes.get("/me", ...requireActiveAuth, requireBrandWorker, brandController.me);
brandRoutes.patch(
  "/me",
  ...requireActiveAuth,
  requireRole(UserRole.BRAND_OWNER),
  validate({ body: updateBrandProfileSchema }),
  brandController.updateMe,
);

brandRoutes.get(
  "/me/workspace",
  ...requireActiveAuth,
  requireRole(UserRole.BRAND_OWNER),
  brandController.getMyWorkspace,
);
brandRoutes.post(
  "/me/workspace",
  ...requireActiveAuth,
  requireRole(UserRole.BRAND_OWNER),
  createBrandWorkspaceRateLimit,
  brandController.createMyWorkspace,
);

brandRoutes.get(
  "/:id",
  optionalAuth,
  validate({ params: brandIdParamSchema }),
  brandController.getPublicById,
);
brandRoutes.get(
  "/:id/products",
  optionalAuth,
  validate({ params: brandIdParamSchema, query: listBrandProductsQuerySchema }),
  brandController.listProducts,
);

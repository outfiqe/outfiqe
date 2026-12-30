import { millisecondsInMinute } from "date-fns/constants";
import { Router } from "express";

import { optionalAuth } from "#middlewares/optional-auth.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";
import { requireFeatureFlag } from "#modules/feature-flags/feature-flags.middleware.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import { requireAcceptedPolicies } from "#modules/policies/policy.middleware.js";

import { productController } from "./product.controller.js";
import {
  adjustStockSchema,
  autocompleteQuerySchema,
  bulkUpdateProductAudienceSchema,
  createProductSchema,
  listFittingProductsQuerySchema,
  listMineProductsQuerySchema,
  listPublicProductsQuerySchema,
  listReviewProductsQuerySchema,
  productIdParamSchema,
  setProductDiscountSchema,
  updateProductAudienceSchema,
  updateProductDiscountSchema,
  updateProductSchema,
  updateSizeChartSchema,
} from "./product.schemas.js";

const requireBrandOwner = [...requireActiveAuth, requireBrandWorker];
const requireSellerAgreements = requireAcceptedPolicies([
  POLICY_AUDIENCE.USER,
  POLICY_AUDIENCE.BRAND,
]);

const FIT_SEARCH_RATE_LIMIT_WINDOW_MS = millisecondsInMinute;
const FIT_SEARCH_RATE_LIMIT_MAX_REQUESTS = 60;

const fitSearchRateLimit = rateLimit({
  namespace: "product-fits",
  windowMs: FIT_SEARCH_RATE_LIMIT_WINDOW_MS,
  max: FIT_SEARCH_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
});

export const productRoutes = Router();

productRoutes.get(
  "/mine",
  ...requireBrandOwner,
  validate({ query: listMineProductsQuerySchema }),
  productController.listMine,
);
productRoutes.get(
  "/mine/audience-summary",
  ...requireBrandOwner,
  productController.getMineAudienceSummary,
);
productRoutes.get(
  "/mine/:id",
  ...requireBrandOwner,
  validate({ params: productIdParamSchema }),
  productController.getMineById,
);
productRoutes.get(
  "/review",
  ...platformGuards.catalogRead,
  validate({ query: listReviewProductsQuerySchema }),
  productController.listForReview,
);
productRoutes.get("/trending", optionalAuth, productController.listTrending);
productRoutes.get("/sale", optionalAuth, productController.listSale);
productRoutes.get("/new-arrivals", optionalAuth, productController.listNewArrivals);
productRoutes.get(
  "/autocomplete",
  validate({ query: autocompleteQuerySchema }),
  productController.autocomplete,
);

productRoutes.get(
  "/",
  optionalAuth,
  validate({ query: listPublicProductsQuerySchema }),
  productController.listPublic,
);
productRoutes.get(
  "/fits",
  optionalAuth,
  requireFeatureFlag("size_fit"),
  fitSearchRateLimit,
  validate({ query: listFittingProductsQuerySchema }),
  productController.listFitting,
);
productRoutes.get(
  "/:id",
  optionalAuth,
  validate({ params: productIdParamSchema }),
  productController.getPublicById,
);

productRoutes.post(
  "/",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ body: createProductSchema }),
  productController.create,
);
productRoutes.patch(
  "/mine/audience",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ body: bulkUpdateProductAudienceSchema }),
  productController.setMineAudience,
);
productRoutes.patch(
  "/:id/audience",
  ...platformGuards.catalogManage,
  validate({ params: productIdParamSchema, body: updateProductAudienceSchema }),
  productController.setAudienceForReview,
);
productRoutes.patch(
  "/:id",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ params: productIdParamSchema, body: updateProductSchema }),
  productController.update,
);
productRoutes.put(
  "/:id/size-chart",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ params: productIdParamSchema, body: updateSizeChartSchema }),
  productController.updateSizeChart,
);
productRoutes.patch(
  "/:id/stock",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ params: productIdParamSchema, body: adjustStockSchema }),
  productController.adjustStock,
);
productRoutes.delete(
  "/:id",
  ...requireBrandOwner,
  validate({ params: productIdParamSchema }),
  productController.delete,
);
productRoutes.post(
  "/:id/discount",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ params: productIdParamSchema, body: setProductDiscountSchema }),
  productController.setDiscount,
);
productRoutes.patch(
  "/:id/discount",
  ...requireBrandOwner,
  requireSellerAgreements,
  validate({ params: productIdParamSchema, body: updateProductDiscountSchema }),
  productController.updateDiscount,
);
productRoutes.delete(
  "/:id/discount",
  ...requireBrandOwner,
  validate({ params: productIdParamSchema }),
  productController.removeDiscount,
);
productRoutes.post(
  "/:id/approve",
  ...platformGuards.catalogManage,
  validate({ params: productIdParamSchema }),
  productController.approve,
);
productRoutes.post(
  "/:id/reject",
  ...platformGuards.catalogManage,
  validate({ params: productIdParamSchema }),
  productController.reject,
);

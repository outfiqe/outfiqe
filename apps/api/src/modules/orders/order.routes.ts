import { millisecondsInHour, millisecondsInMinute } from "date-fns/constants";
import { Router } from "express";

import { UserRole } from "#generated/prisma/enums.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { getAuthPrincipal } from "#middlewares/require-auth.js";
import { requireRole } from "#middlewares/require-role.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import { requireAcceptedPolicies } from "#modules/policies/policy.middleware.js";

import { orderCancellationRequestRoutes } from "./cancellation-requests/cancellation-request.routes.js";
import { orderController } from "./order.controller.js";
import {
  advanceBrandFulfilmentGroupSchema,
  advanceFulfilmentSchema,
  cancelMyOrderSchema,
  cancelOrderSchema,
  checkoutBodySchema,
  checkoutDeliveryCoverageQuerySchema,
  fulfilmentGroupIdParamSchema,
  listAdminOrdersQuerySchema,
  listBrandFulfilmentGroupsQuerySchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  requestGroupCancellationSchema,
  returnOrderSchema,
} from "./order.schemas.js";
import { orderRefundRoutes } from "./refunds/refund.routes.js";
import { orderUnavailableItemRoutes } from "./unavailable-items/unavailable-item.routes.js";

const CHECKOUT_WINDOW_MS = 5 * millisecondsInMinute;
const CHECKOUT_MAX_REQUESTS = 10;

const checkoutRateLimit = rateLimit({
  namespace: "checkout",
  windowMs: CHECKOUT_WINDOW_MS,
  max: CHECKOUT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many checkout attempts. Please wait a moment and try again.",
});

const CHECKOUT_BURST_WINDOW_MS = millisecondsInMinute;
const CHECKOUT_BURST_MAX_REQUESTS = 5;

const checkoutBurstRateLimit = rateLimit({
  namespace: "checkout-burst",
  windowMs: CHECKOUT_BURST_WINDOW_MS,
  max: CHECKOUT_BURST_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many checkout attempts. Please wait a moment and try again.",
});

const DELIVERY_COVERAGE_WINDOW_MS = millisecondsInMinute;
const DELIVERY_COVERAGE_MAX_REQUESTS = 60;

const deliveryCoverageRateLimit = rateLimit({
  namespace: "checkout-delivery-coverage",
  windowMs: DELIVERY_COVERAGE_WINDOW_MS,
  max: DELIVERY_COVERAGE_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many delivery checks. Please wait a moment and try again.",
});

const CANCEL_WINDOW_MS = millisecondsInHour;
const CANCEL_MAX_REQUESTS = 10;

const cancelMyOrderRateLimit = rateLimit({
  namespace: "order-cancel-mine",
  windowMs: CANCEL_WINDOW_MS,
  max: CANCEL_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many cancellation attempts. Please wait a moment and try again.",
});

const BRAND_FULFILMENT_WINDOW_MS = millisecondsInMinute;
const BRAND_FULFILMENT_MAX_REQUESTS = 30;

const brandFulfilmentRateLimit = rateLimit({
  namespace: "order-brand-fulfilment",
  windowMs: BRAND_FULFILMENT_WINDOW_MS,
  max: BRAND_FULFILMENT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many shipment updates. Please wait a moment and try again.",
});

const requireBrandOwner = [...requireActiveAuth, requireBrandWorker];
const requireShopper = [...requireActiveAuth, requireRole(UserRole.CUSTOMER)];

export const orderRoutes = Router();

orderRoutes.use(orderRefundRoutes);
orderRoutes.use(orderUnavailableItemRoutes);
orderRoutes.use(orderCancellationRequestRoutes);

/*
  Static/prefixed paths first — Express would otherwise never reach them once the
  "/:orderId"-shaped route below matched the same segment.
 */
orderRoutes.get(
  "/admin",
  ...platformGuards.ordersRead,
  validate({ query: listAdminOrdersQuerySchema }),
  orderController.listAllAdmin,
);

orderRoutes.get(
  "/admin/:orderId",
  ...platformGuards.ordersRead,
  validate({ params: orderIdParamSchema }),
  orderController.getAdmin,
);

orderRoutes.get(
  "/admin/:orderId/receipt",
  ...platformGuards.ordersRead,
  validate({ params: orderIdParamSchema }),
  orderController.getReceiptAdmin,
);

orderRoutes.patch(
  "/admin/:orderId/fulfilment",
  ...platformGuards.ordersManage,
  validate({ params: orderIdParamSchema, body: advanceFulfilmentSchema }),
  orderController.advanceFulfilment,
);

orderRoutes.post(
  "/admin/:orderId/cancel",
  ...platformGuards.ordersManage,
  validate({ params: orderIdParamSchema, body: cancelOrderSchema }),
  orderController.cancel,
);

orderRoutes.post(
  "/admin/:orderId/return",
  ...platformGuards.ordersManage,
  validate({ params: orderIdParamSchema, body: returnOrderSchema }),
  orderController.markReturned,
);

orderRoutes.get(
  "/brand/fulfilment-groups",
  ...requireBrandOwner,
  validate({ query: listBrandFulfilmentGroupsQuerySchema }),
  orderController.listMyBrandFulfilmentGroups,
);

orderRoutes.get(
  "/brand/fulfilment-groups/:groupId",
  ...requireBrandOwner,
  validate({ params: fulfilmentGroupIdParamSchema }),
  orderController.getMyBrandFulfilmentGroup,
);

orderRoutes.patch(
  "/brand/fulfilment-groups/:groupId",
  ...requireBrandOwner,
  brandFulfilmentRateLimit,
  validate({ params: fulfilmentGroupIdParamSchema, body: advanceBrandFulfilmentGroupSchema }),
  orderController.advanceMyBrandFulfilmentGroup,
);

orderRoutes.post(
  "/brand/fulfilment-groups/:groupId/request-cancellation",
  ...requireBrandOwner,
  brandFulfilmentRateLimit,
  validate({ params: fulfilmentGroupIdParamSchema, body: requestGroupCancellationSchema }),
  orderController.requestMyBrandFulfilmentGroupCancellation,
);

orderRoutes.get(
  "/checkout/delivery-coverage",
  ...requireShopper,
  deliveryCoverageRateLimit,
  validate({ query: checkoutDeliveryCoverageQuerySchema }),
  orderController.getCheckoutDeliveryCoverage,
);

orderRoutes.post(
  "/checkout",
  ...requireShopper,
  requireAcceptedPolicies([POLICY_AUDIENCE.USER]),
  checkoutBurstRateLimit,
  checkoutRateLimit,
  validate({ body: checkoutBodySchema }),
  orderController.checkout,
);

orderRoutes.get(
  "/",
  ...requireShopper,
  validate({ query: listOrdersQuerySchema }),
  orderController.list,
);

orderRoutes.get(
  "/:orderId",
  ...requireShopper,
  validate({ params: orderIdParamSchema }),
  orderController.get,
);

orderRoutes.get(
  "/:orderId/receipt",
  ...requireShopper,
  validate({ params: orderIdParamSchema }),
  orderController.getReceipt,
);

orderRoutes.post(
  "/:orderId/cancel",
  ...requireShopper,
  cancelMyOrderRateLimit,
  validate({ params: orderIdParamSchema, body: cancelMyOrderSchema }),
  orderController.cancelMine,
);

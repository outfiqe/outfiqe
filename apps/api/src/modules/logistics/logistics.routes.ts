import { Router } from "express";

import { logisticsAlertRoutes } from "./alerts/alert.routes.js";
import { logisticsBagTagRoutes } from "./bag-tags/bag-tag.routes.js";
import { logisticsCodRoutes } from "./cod/cod.routes.js";
import { logisticsCustomerTrackingRoutes } from "./customer-tracking/customer-tracking.routes.js";
import { logisticsCoverageRoutes } from "./delivery-coverage/coverage.routes.js";
import { logisticsHubOperationRoutes } from "./hub-operations/hub-operation.routes.js";
import { logisticsHubRoutes } from "./hubs/hub.routes.js";
import { partnerWebhookReceiptRoutes } from "./partner-webhooks/partner-webhook.routes.js";
import { logisticsPartnerRoutes } from "./partners/partner.routes.js";
import { logisticsPickupLocationRoutes } from "./pickup-locations/pickup-location.routes.js";
import { logisticsPickupRoutes } from "./pickups/pickup.routes.js";
import {
  logisticsAdminRefusalRoutes,
  logisticsCodEligibilityRoutes,
} from "./refusals/refusal.routes.js";
import {
  logisticsAdminReliabilityRoutes,
  logisticsBrandReliabilityRoutes,
} from "./reliability/reliability.routes.js";
import { logisticsBrandReturnRoutes } from "./returns/brand-return.routes.js";
import { logisticsReturnRoutes } from "./returns/return.routes.js";
import {
  logisticsRiderEarningAdminRoutes,
  logisticsRiderEarningRoutes,
  logisticsRiderPayRateRoutes,
} from "./rider-pay/rider-pay.routes.js";
import { logisticsRiderRoutes } from "./riders/rider.routes.js";
import { logisticsRiderTaskRoutes } from "./rounds/rider-task.routes.js";
import {
  logisticsPickupBoardRoutes,
  logisticsRiderTaskAdminRoutes,
} from "./rounds/rounds.routes.js";
import { logisticsHubShipmentRoutes } from "./shipments/shipment.routes.js";

export const logisticsRoutes = Router();

logisticsRoutes.use("/admin/hubs", logisticsHubRoutes);
logisticsRoutes.use("/admin/riders", logisticsRiderRoutes);
logisticsRoutes.use("/admin/rider-pay-rates", logisticsRiderPayRateRoutes);
logisticsRoutes.use("/admin/rider-earnings", logisticsRiderEarningAdminRoutes);
logisticsRoutes.use("/admin/bag-tag-batches", logisticsBagTagRoutes);
logisticsRoutes.use("/admin/pickup-board", logisticsPickupBoardRoutes);
logisticsRoutes.use("/admin/rider-tasks", logisticsRiderTaskAdminRoutes);
logisticsRoutes.use("/admin/partners/:partnerId/webhook-receipts", partnerWebhookReceiptRoutes);
logisticsRoutes.use("/admin/partners", logisticsPartnerRoutes);
logisticsRoutes.use("/admin/cod", logisticsCodRoutes);
logisticsRoutes.use("/admin/coverage-gaps", logisticsCoverageRoutes);
logisticsRoutes.use("/admin/alerts", logisticsAlertRoutes);
logisticsRoutes.use("/hub", logisticsHubOperationRoutes);
logisticsRoutes.use("/hub", logisticsHubShipmentRoutes);
logisticsRoutes.use("/hub", logisticsReturnRoutes);
logisticsRoutes.use("/admin/brand-reliability", logisticsAdminReliabilityRoutes);
logisticsRoutes.use("/admin/orders/:orderId/delivery-refusals", logisticsAdminRefusalRoutes);
logisticsRoutes.use("/brand/reliability", logisticsBrandReliabilityRoutes);
logisticsRoutes.use("/brand/returns", logisticsBrandReturnRoutes);
logisticsRoutes.use("/cod-eligibility", logisticsCodEligibilityRoutes);
logisticsRoutes.use("/brand/pickup-locations", logisticsPickupLocationRoutes);
logisticsRoutes.use("/brand/pickups", logisticsPickupRoutes);
logisticsRoutes.use("/rider/tasks", logisticsRiderTaskRoutes);
logisticsRoutes.use("/rider/earnings", logisticsRiderEarningRoutes);
logisticsRoutes.use("/orders/:orderId", logisticsCustomerTrackingRoutes);

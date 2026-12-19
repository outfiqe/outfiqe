import * as Sentry from "@sentry/node";
import cookieParser from "cookie-parser";
import cors from "cors";
import type { Express, Response } from "express";
import express from "express";
import helmet from "helmet";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { isAllowedOrigin } from "#lib/cors.utils.js";
import {
  createQueueDashboardRouter,
  QUEUE_DASHBOARD_BASE_PATH,
} from "#lib/queue-dashboard.utils.js";
import { checkReadiness } from "#lib/readiness.utils.js";
import logger from "#lib/winston.utils.js";
import { listOutboxQueues } from "#outbox/outbox.queues.js";
import { describeError } from "#redis/redis.utils.js";

import { accountClosureAdminRoutes } from "./modules/account-privacy/account-closure.admin.routes.js";
import { accountPrivacyRoutes } from "./modules/account-privacy/account-privacy.routes.js";
import { achievementRoutes } from "./modules/achievements/achievement.routes.js";
import { addressRoutes } from "./modules/addresses/address.routes.js";
import { adminInviteRoutes } from "./modules/admin-invites/admin-invite.routes.js";
import { announcementRoutes } from "./modules/announcements/announcement.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { facebookWebhookRoutes } from "./modules/auth/oauth/facebook.webhooks.routes.js";
import { oauthRoutes } from "./modules/auth/oauth/oauth.routes.js";
import { badgeRoutes } from "./modules/badges/badge.routes.js";
import { bankAccountRoutes } from "./modules/bank-accounts/bank-account.routes.js";
import { bankQrVerificationRoutes } from "./modules/bank-qr-verification/bank-qr-verification.routes.js";
import { brandActivityRoutes } from "./modules/brand-activity/brand-activity.routes.js";
import { brandApplicationRoutes } from "./modules/brand-applications/brand-application.routes.js";
import { brandBankAccountRoutes } from "./modules/brand-bank-accounts/brand-bank-account.routes.js";
import { brandComplianceAdminRoutes } from "./modules/brand-compliance/brand-compliance.admin.routes.js";
import { brandComplianceRoutes } from "./modules/brand-compliance/brand-compliance.routes.js";
import { brandOverviewRoutes } from "./modules/brand-overview/brand-overview.routes.js";
import { brandPayoutRoutes } from "./modules/brand-payouts/brand-payout.routes.js";
import { brandRoutes } from "./modules/brands/brand.routes.js";
import {
  businessDetailsAdminRoutes,
  businessDetailsRoutes,
} from "./modules/business-details/business-details.routes.js";
import { cartRoutes } from "./modules/cart/cart.routes.js";
import { categoryRoutes } from "./modules/categories/category.routes.js";
import { challengeRoutes } from "./modules/challenges/challenge.routes.js";
import { chatRoutes } from "./modules/chat/chat.routes.js";
import { conversationRoutes } from "./modules/chat/conversations/conversation.routes.js";
import { collectionRoutes } from "./modules/collections/collection.routes.js";
import { commissionRoutes } from "./modules/commissions/commission.routes.js";
import { contentReportRoutes } from "./modules/content-reports/content-report.routes.js";
import { couponCustomerRoutes } from "./modules/coupons/coupon.customer.routes.js";
import { couponRoutes } from "./modules/coupons/coupon.routes.js";
import { creatorCompetitionRoutes } from "./modules/creator-competitions/creator-competition.routes.js";
import { creatorLeaderboardRoutes } from "./modules/creator-leaderboard/creator-leaderboard.routes.js";
import { creatorLinkRoutes } from "./modules/creator-links/creator-link.routes.js";
import { creatorLookRoutes } from "./modules/creator-looks/creator-look.routes.js";
import { creatorOverviewRoutes } from "./modules/creator-overview/creator-overview.routes.js";
import { creatorRoutes } from "./modules/creators/creator.routes.js";
import { crmAccessRoutes } from "./modules/crm-access/crm-access.routes.js";
import { crmActivitiesRoutes } from "./modules/crm-activities/crm-activities.routes.js";
import { crmAuditRoutes } from "./modules/crm-audit/crm-audit.routes.js";
import { crmBillingRoutes } from "./modules/crm-billing/crm-billing.routes.js";
import { crmContactsRoutes } from "./modules/crm-contacts/crm-contacts.routes.js";
import { crmPipelineRoutes } from "./modules/crm-pipeline/crm-pipeline.routes.js";
import { crmRelationshipsRoutes } from "./modules/crm-relationships/crm-relationships.routes.js";
import { crmReportingRoutes } from "./modules/crm-reporting/crm-reporting.routes.js";
import { crmTicketsRoutes } from "./modules/crm-tickets/crm-tickets.routes.js";
import { deliveryZoneRoutes } from "./modules/delivery-zones/delivery-zone.routes.js";
import {
  featureFlagsRoutes,
  viewerFeatureFlagsRoutes,
} from "./modules/feature-flags/feature-flags.routes.js";
import { financialRollupRoutes } from "./modules/financial-rollup/financial-rollup.routes.js";
import { fitProfileRoutes } from "./modules/fit-profile/fit-profile.routes.js";
import { followRoutes } from "./modules/follows/follow.routes.js";
import { heroSlideRoutes } from "./modules/hero-slides/hero-slide.routes.js";
import { imageProcessingQueues } from "./modules/image-processing/image-processing.queue.js";
import { imageProcessingRoutes } from "./modules/image-processing/image-processing.routes.js";
import { resolvedImageStorageRootDir } from "./modules/image-processing/image-processing.storage.js";
import { leaderboardRoutes } from "./modules/leaderboard/leaderboard.routes.js";
import { legalHoldRoutes } from "./modules/legal-holds/legal-holds.routes.js";
import { locationRoutes } from "./modules/locations/location.routes.js";
import { logisticsRoutes } from "./modules/logistics/logistics.routes.js";
import { partnerWebhookRoutes } from "./modules/logistics/partner-webhooks/partner-webhook.routes.js";
import { moderationRecordRoutes } from "./modules/moderation-records/moderation-record.routes.js";
import { museApplicationRoutes } from "./modules/muse-applications/muse-application.routes.js";
import { nepalBankRoutes } from "./modules/nepal-banks/nepal-bank.routes.js";
import { notificationRoutes } from "./modules/notifications/notification.routes.js";
import { orderRoutes } from "./modules/orders/order.routes.js";
import { outfitAdminRoutes } from "./modules/outfit-admin/outfit-admin.routes.js";
import { outfitOfferRoutes } from "./modules/outfit-offers/outfit-offer.routes.js";
import { outfitSlotTypeRoutes } from "./modules/outfit-slot-types/outfit-slot-type.routes.js";
import { outfitRoutes } from "./modules/outfits/outfit.routes.js";
import { paymentRoutes } from "./modules/payments/payment.routes.js";
import { platformAuditRoutes } from "./modules/platform-audit/platform-audit.routes.js";
import { platformFeaturesRoutes } from "./modules/platform-features/platform-features.routes.js";
import { impersonationRequestAudit } from "./modules/platform-impersonation/platform-impersonation.audit.js";
import { platformImpersonationRoutes } from "./modules/platform-impersonation/platform-impersonation.routes.js";
import { platformJobsRoutes } from "./modules/platform-jobs/platform-jobs.routes.js";
import { platformMetricsRoutes } from "./modules/platform-metrics/platform-metrics.routes.js";
import { requireCoFounder } from "./modules/platform-nav-access/platform-nav-access.middleware.js";
import { platformNavAccessRoutes } from "./modules/platform-nav-access/platform-nav-access.routes.js";
import { platformRolesRoutes } from "./modules/platform-roles/platform-roles.routes.js";
import { platformSettingsRoutes } from "./modules/platform-settings/platform-settings.routes.js";
import { platformSuspensionsRoutes } from "./modules/platform-suspensions/platform-suspensions.routes.js";
import { policyAdminRoutes } from "./modules/policies/policy.admin.routes.js";
import { policyRoutes } from "./modules/policies/policy.routes.js";
import { productAnalyticsRoutes } from "./modules/product-analytics/product-analytics.routes.js";
import { productReviewRoutes } from "./modules/product-reviews/product-review.routes.js";
import { productTypeRoutes } from "./modules/product-types/product-type.routes.js";
import { productRoutes } from "./modules/products/product.routes.js";
import { pushRoutes } from "./modules/push/push.routes.js";
import { saleRoutes } from "./modules/sale/sale.routes.js";
import { sizeStandardRoutes } from "./modules/size-standards/size-standard.routes.js";
import { supportRoutes } from "./modules/support/support.routes.js";
import { tagReportRoutes } from "./modules/tag-reports/tag-report.routes.js";
import { tagReviewRoutes } from "./modules/tag-reviews/tag-review.routes.js";
import { tastePreferenceRoutes } from "./modules/taste-preferences/taste-preference.routes.js";
import { tourRoutes } from "./modules/tours/tour.routes.js";
import { trendingRoutes } from "./modules/trending/trending.routes.js";
import { uploadRoutes } from "./modules/uploads/upload.routes.js";
import { userRoutes } from "./modules/users/user.routes.js";
import { wishlistRoutes } from "./modules/wishlist/wishlist.routes.js";
import { withdrawRoutes } from "./modules/withdraw/withdraw.routes.js";
import { xpRoutes } from "./modules/xp/xp.routes.js";
import { resolveClientIp, TRUSTED_PROXY_HOPS } from "./shared/middlewares/client-ip.js";
import { errorHandler } from "./shared/middlewares/error-handler.js";
import { httpLogger } from "./shared/middlewares/http-logger.js";
import { resolvedUploadsDir } from "./shared/storage/storage.factory.js";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;
const LOCAL_STORAGE_DRIVER = "local";
const CROSS_ORIGIN_RESOURCE_POLICY_HEADER = "Cross-Origin-Resource-Policy";
const CROSS_ORIGIN_RESOURCE_POLICY = "cross-origin";

const staticAssetOptions = {
  setHeaders: (res: Response) =>
    res.setHeader(CROSS_ORIGIN_RESOURCE_POLICY_HEADER, CROSS_ORIGIN_RESOURCE_POLICY),
};

const applySecurityMiddleware = (app: Express): void => {
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: {
        maxAge: ONE_YEAR_IN_SECONDS,
        includeSubDomains: true,
        preload: true,
      },
      frameguard: { action: "deny" },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin, env.ALLOWED_ORIGINS, env.TENANT_BASE_DOMAIN));
      },
      credentials: true,
    }),
  );
};

const mountStaticAssets = (app: Express): void => {
  if (env.STORAGE_DRIVER === LOCAL_STORAGE_DRIVER) {
    app.use("/uploads", express.static(resolvedUploadsDir, staticAssetOptions));
  }
  app.use(
    "/image-processing-assets",
    express.static(resolvedImageStorageRootDir, staticAssetOptions),
  );
};

const mountHealthChecks = (app: Express): void => {
  app.get("/health", (_req, res) => {
    sendSuccess(res, { status: "ok" }, "Service is healthy");
  });

  app.get("/ready", async (_req, res) => {
    try {
      await checkReadiness();
      sendSuccess(res, { status: "ready" }, "Service is ready");
    } catch (error) {
      logger.error(`Readiness check failed: ${describeError(error)}`);
      res
        .status(HTTP_STATUS.SERVICE_UNAVAILABLE)
        .json({ success: false, message: "Service is not ready", data: null });
    }
  });
};

const mountCoreRoutes = (app: Express): void => {
  app.use("/api/users", userRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/auth/oauth", oauthRoutes);
  app.use("/api/webhooks/facebook", facebookWebhookRoutes);
  app.use("/api/brand-applications", brandApplicationRoutes);
  app.use("/api/brands", brandRoutes);
  app.use("/api/brands", brandOverviewRoutes);
  app.use("/api/brands", brandActivityRoutes);
  app.use("/api/muse-applications", museApplicationRoutes);
  app.use("/api/creators", creatorRoutes);
  app.use("/api/creators", creatorOverviewRoutes);
  app.use("/api/admin/invites", adminInviteRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/products/:productId/reviews", productReviewRoutes);
  app.use("/api/product-types", productTypeRoutes);
  app.use("/api/size-standards", sizeStandardRoutes);
  app.use("/api/feature-flags", viewerFeatureFlagsRoutes);
  app.use("/api/outfit-slot-types", outfitSlotTypeRoutes);
  app.use("/api/outfits", outfitRoutes);
  app.use("/api/outfit-offers", outfitOfferRoutes);
  app.use("/api/cart", cartRoutes);
  app.use("/api/addresses", addressRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/delivery-zones", deliveryZoneRoutes);
  app.use("/api/locations", locationRoutes);
  app.use("/api/logistics", logisticsRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/commissions", commissionRoutes);
  app.use("/api/collections", collectionRoutes);
  app.use("/api/policies", policyRoutes);
  app.use("/api/brand-compliance", brandComplianceRoutes);
  app.use("/api/business-details", businessDetailsRoutes);
  app.use("/api/account", accountPrivacyRoutes);
};

const mountCrmRoutes = (app: Express): void => {
  app.use("/api/crm/billing", crmBillingRoutes);
  app.use("/api/crm", impersonationRequestAudit);
  app.use("/api/crm", crmRelationshipsRoutes);
  app.use("/api/crm", crmContactsRoutes);
  app.use("/api/crm", crmPipelineRoutes);
  app.use("/api/crm", crmActivitiesRoutes);
  app.use("/api/crm", crmTicketsRoutes);
  app.use("/api/crm", crmReportingRoutes);
  app.use("/api/crm", crmAuditRoutes);
  app.use("/api/crm", crmAccessRoutes);
};

const mountPlatformRoutes = (app: Express): void => {
  app.use("/api/platform", platformAuditRoutes);
  app.use("/api/platform/moderation-records", moderationRecordRoutes);
  app.use("/api/platform", platformMetricsRoutes);
  app.use("/api/platform", productAnalyticsRoutes);
  app.use("/api/platform", platformFeaturesRoutes);
  app.use("/api/platform", platformSettingsRoutes);
  app.use("/api/platform", featureFlagsRoutes);
  app.use("/api/platform", outfitAdminRoutes);
  app.use("/api/platform", platformJobsRoutes);
  app.use("/api/platform", platformImpersonationRoutes);
  app.use("/api/platform", platformNavAccessRoutes);
  app.use("/api/platform", platformRolesRoutes);
  app.use("/api/platform", platformSuspensionsRoutes);
  app.use("/api/platform", policyAdminRoutes);
  app.use("/api/platform", brandComplianceAdminRoutes);
  app.use("/api/platform", businessDetailsAdminRoutes);
  app.use("/api/platform", accountClosureAdminRoutes);
  app.use("/api/platform", legalHoldRoutes);
};

const mountCommunityAndFinanceRoutes = (app: Express): void => {
  app.use("/api/creator-links", creatorLinkRoutes);
  app.use("/api/creator-looks", creatorLookRoutes);
  app.use("/api/follows", followRoutes);
  app.use("/api/wishlist", wishlistRoutes);
  app.use("/api/uploads", uploadRoutes);
  app.use("/api/categories", categoryRoutes);
  app.use("/api/taste-preferences", tastePreferenceRoutes);
  app.use("/api/fit-profile", fitProfileRoutes);
  app.use("/api/tours", tourRoutes);
  app.use("/api/hero-slides", heroSlideRoutes);
  app.use("/api/image-processing", imageProcessingRoutes);
  app.use("/api/admin/trending", trendingRoutes);
  app.use("/api/admin/sale", saleRoutes);
  app.use("/api/leaderboard", leaderboardRoutes);
  app.use("/api/creator-leaderboard", creatorLeaderboardRoutes);
  app.use("/api/xp", xpRoutes);
  app.use("/api/achievements", achievementRoutes);
  app.use("/api/badges", badgeRoutes);
  app.use("/api/challenges", challengeRoutes);
  app.use("/api/creator-competitions", creatorCompetitionRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/banks", nepalBankRoutes);
  app.use("/api/bank-accounts", bankAccountRoutes);
  app.use("/api/bank-qr-verification", bankQrVerificationRoutes);
  app.use("/api/brand-bank-accounts", brandBankAccountRoutes);
  app.use("/api/brand-payouts", brandPayoutRoutes);
  app.use("/api/withdraw", withdrawRoutes);
  app.use("/api/admin/financial-rollup", financialRollupRoutes);
  app.use("/api/admin/coupons", couponRoutes);
  app.use("/api/admin/announcements", announcementRoutes);
  app.use("/api/coupons", couponCustomerRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/conversations", conversationRoutes);
  app.use("/api/support", supportRoutes);
  app.use("/api/tag-reviews", tagReviewRoutes);
  app.use("/api/tag-reports", tagReportRoutes);
  app.use("/api/content-reports", contentReportRoutes);
  app.use("/api/push", pushRoutes);
};

export const createApp = () => {
  const app = express();

  app.set("trust proxy", TRUSTED_PROXY_HOPS);
  app.use(resolveClientIp);

  applySecurityMiddleware(app);
  app.use("/api/webhooks/delivery-partners", httpLogger, partnerWebhookRoutes);
  app.use(express.json());
  app.use(cookieParser());
  app.use(httpLogger);

  mountStaticAssets(app);
  app.use(
    QUEUE_DASHBOARD_BASE_PATH,
    ...requireCoFounder,
    createQueueDashboardRouter([...Object.values(imageProcessingQueues), ...listOutboxQueues()]),
  );

  mountHealthChecks(app);
  mountCoreRoutes(app);
  mountCrmRoutes(app);
  mountPlatformRoutes(app);
  mountCommunityAndFinanceRoutes(app);

  Sentry.setupExpressErrorHandler(app);
  app.use(errorHandler);

  return app;
};

import { CRM_COUNTER_RECONCILE_INTERVAL_MS, recomputeCrmCounters } from "#lib/crm-counters.js";
import {
  IDEMPOTENCY_KEY_RETENTION_SWEEP_INTERVAL_MS,
  runIdempotencyKeyRetentionSweep,
} from "#lib/idempotency.utils.js";
import { nextIsoWeekStart } from "#lib/iso-week.utils.js";
import { accountClosureReminderService } from "#modules/account-privacy/account-closure.reminder.js";
import { accountErasureWorker } from "#modules/account-privacy/account-erasure.worker.js";
import {
  ERASURE_SWEEP_INTERVAL_MS,
  REOPEN_REMINDER_SWEEP_INTERVAL_MS,
} from "#modules/account-privacy/account-privacy.constants.js";
import { DYNAMIC_BADGE_RECHECK_INTERVAL_MS } from "#modules/achievements/achievement.constants.js";
import { achievementService } from "#modules/achievements/achievement.service.js";
import { ANNOUNCEMENT_SCHEDULE_SWEEP_INTERVAL_MS } from "#modules/announcements/announcement.constants.js";
import { runAnnouncementScheduledDispatch } from "#modules/announcements/announcement.lifecycle.js";
import { AUTH_RETENTION_SWEEP_INTERVAL_MS } from "#modules/auth/auth.constants.js";
import { runAuthRetentionSweep } from "#modules/auth/auth.retention.js";
import { BRAND_ACTIVITY_RETENTION_SWEEP_INTERVAL_MS } from "#modules/brand-activity/brand-activity.constants.js";
import { runBrandActivityRetentionSweep } from "#modules/brand-activity/brand-activity.retention.js";
import { SELLING_HOLD_SWEEP_INTERVAL_MS } from "#modules/brand-compliance/selling-hold.constants.js";
import { sellingHoldService } from "#modules/brand-compliance/selling-hold.service.js";
import { runBrandPayoutLifecycleSweep } from "#modules/brand-payouts/brand-payout.lifecycle.js";
import { COMMISSION_SWEEP_INTERVAL_MS } from "#modules/commissions/commission.constants.js";
import { runCommissionLifecycleSweep } from "#modules/commissions/commission.lifecycle.js";
import { creatorCompetitionService } from "#modules/creator-competitions/creator-competition.service.js";
import { CREATOR_LEADERBOARD_RECOMPUTE_INTERVAL_MS } from "#modules/creator-leaderboard/creator-leaderboard.constants.js";
import { creatorLeaderboardService } from "#modules/creator-leaderboard/creator-leaderboard.service.js";
import {
  DISCOVERY_PROMOTION_INTERVAL_MS,
  TAG_TREND_AGGREGATION_INTERVAL_MS,
  TAG_TREND_SCORING_INTERVAL_MS,
  TRENDING_AGGREGATION_INTERVAL_MS,
  TRENDING_SCORING_INTERVAL_MS,
} from "#modules/creator-looks/creator-look.constants.js";
import { promoteHeldNewAccountLooks } from "#modules/creator-looks/creator-look.discovery.js";
import { creatorLookService } from "#modules/creator-looks/creator-look.service.js";
import { TRIAL_EXPIRY_SWEEP_INTERVAL_MS } from "#modules/crm-access/crm-access.constants.js";
import { runCrmTrialExpirySweep } from "#modules/crm-access/organizations/organization-trial.jobs.js";
import {
  INVOICE_RECONCILE_INTERVAL_MS,
  RENEWAL_SWEEP_INTERVAL_MS,
} from "#modules/crm-billing/crm-billing.constants.js";
import {
  runCrmBillingReconciliationSweep,
  runCrmSubscriptionRenewalSweep,
} from "#modules/crm-billing/crm-billing.jobs.js";
import {
  FASTEST_GROWING_RECOMPUTE_INTERVAL_MS,
  MOST_PURCHASED_RECOMPUTE_INTERVAL_MS,
  TRENDING_RECOMPUTE_INTERVAL_MS,
} from "#modules/leaderboard/leaderboard.constants.js";
import { leaderboardService } from "#modules/leaderboard/leaderboard.service.js";
import {
  BRAND_RETURN_AUTO_CONFIRM_INTERVAL_MS,
  LOGISTICS_ALERT_SWEEP_INTERVAL_MS,
  PARTNER_TRACKING_POLL_INTERVAL_MS,
  PARTNER_WEBHOOK_RECEIPT_RETENTION_INTERVAL_MS,
  RIDER_EARNING_RELEASE_INTERVAL_MS,
  runBrandReturnAutoConfirm,
  runLogisticsAlertSweep,
  runPartnerTrackingPoll,
  runPartnerWebhookReceiptRetentionSweep,
  runRiderEarningRelease,
  runStuckPartnerBookingSweep,
  STUCK_PARTNER_BOOKING_SWEEP_INTERVAL_MS,
} from "#modules/logistics/logistics.jobs.js";
import { MUSE_APPLICATION_RETENTION_SWEEP_INTERVAL_MS } from "#modules/muse-applications/muse-application.constants.js";
import { runMuseApplicationPhotoRetentionSweep } from "#modules/muse-applications/muse-application.retention.js";
import { MUSE_ELIGIBILITY_NOTICE_INTERVAL_MS } from "#modules/muse-applications/muse-eligibility.constants.js";
import { runMuseEligibilityNotice } from "#modules/muse-applications/muse-eligibility.notice.js";
import { NOTIFICATION_RETENTION_SWEEP_INTERVAL_MS } from "#modules/notifications/notification.constants.js";
import { runNotificationRetentionSweep } from "#modules/notifications/notification.retention.js";
import {
  REFUND_DETAILS_REMINDER_INTERVAL_MS,
  STALE_PENDING_REFUND_SWEEP_INTERVAL_MS,
  STALE_SHIPMENT_REMINDER_INTERVAL_MS,
} from "#modules/orders/order.constants.js";
import { runStaleShipmentReminderDigest } from "#modules/orders/order.jobs.js";
import {
  runRefundDetailsReminder,
  runStalePendingRefundSweep,
} from "#modules/orders/refunds/refund.jobs.js";
import { OFFER_LIFECYCLE_INTERVAL_MS } from "#modules/outfit-offers/outfit-offer.constants.js";
import { runOutfitOfferLifecycleSweep } from "#modules/outfit-offers/outfit-offer.lifecycle.js";
import { OUTFIT_PHOTO_CLEANUP } from "#modules/outfits/outfit.constants.js";
import { runOutfitPhotoCleanupSweep } from "#modules/outfits/photos/photo.service.js";
import { RECONCILE_CHECK_INTERVAL_MS } from "#modules/payments/payment.constants.js";
import { runPaymentReconciliationSweep } from "#modules/payments/payment.reconciliation.js";
import { IMPERSONATION_REAP_INTERVAL_MS } from "#modules/platform-impersonation/platform-impersonation.constants.js";
import { platformImpersonationService } from "#modules/platform-impersonation/platform-impersonation.service.js";
import { OUTBOX_BACKLOG_ALERT } from "#modules/platform-jobs/platform-jobs.constants.js";
import { runOutboxBacklogCheck } from "#modules/platform-jobs/platform-jobs.monitor.js";
import { PLATFORM_METRICS_SNAPSHOT_INTERVAL_MS } from "#modules/platform-metrics/platform-metrics.constants.js";
import { platformMetricsService } from "#modules/platform-metrics/platform-metrics.service.js";
import { SUSPENSION_EXPIRY_SWEEP_INTERVAL_MS } from "#modules/platform-suspensions/platform-suspensions.constants.js";
import { runSuspensionExpirySweep } from "#modules/platform-suspensions/platform-suspensions.expiry.js";
import { INVENTORY_RECONCILIATION_INTERVAL_MS } from "#modules/products/product.constants.js";
import { runInventoryLedgerReconciliation } from "#modules/products/product.jobs.js";
import { SALE_SCORING_INTERVAL_MS } from "#modules/sale/sale.constants.js";
import { saleService } from "#modules/sale/sale.service.js";
import { SUPPORT_AUTO_CLOSE_JOB_INTERVAL_MS } from "#modules/support/support.constants.js";
import { runSupportAutoCloseSweep } from "#modules/support/support.lifecycle.js";
import {
  TAG_REVIEW_REMINDER_INTERVAL_MS,
  TAG_REVIEW_SLA_SWEEP_INTERVAL_MS,
} from "#modules/tag-reviews/tag-review.constants.js";
import {
  runTagReviewReminderDigest,
  runTagReviewSlaSweep,
} from "#modules/tag-reviews/tag-review.jobs.js";
import {
  AGGREGATION_INTERVAL_MS,
  SCORING_INTERVAL_MS,
} from "#modules/trending/trending.constants.js";
import { trendingService } from "#modules/trending/trending.service.js";
import {
  OUTBOX_RELAY_INTERVAL_MS,
  OUTBOX_RETENTION_SWEEP_INTERVAL_MS,
} from "#outbox/outbox.constants.js";
import { runOutboxRelay, runOutboxRetentionSweep } from "#outbox/outbox.service.js";
import type { BoundaryJob, RecurringJob } from "#scheduling/scheduler.types.js";

export const INTERVAL_JOBS: RecurringJob[] = [
  {
    name: "outbox-relay",
    run: runOutboxRelay,
    intervalMs: OUTBOX_RELAY_INTERVAL_MS,
  },
  {
    name: "outbox-retention-sweep",
    run: runOutboxRetentionSweep,
    intervalMs: OUTBOX_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "outbox-backlog-check",
    run: runOutboxBacklogCheck,
    intervalMs: OUTBOX_BACKLOG_ALERT.CHECK_INTERVAL_MS,
  },
  {
    name: "idempotency-key-retention-sweep",
    run: runIdempotencyKeyRetentionSweep,
    intervalMs: IDEMPOTENCY_KEY_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "inventory-ledger-reconciliation",
    run: runInventoryLedgerReconciliation,
    intervalMs: INVENTORY_RECONCILIATION_INTERVAL_MS,
  },
  {
    name: "announcement-scheduled-dispatch",
    run: runAnnouncementScheduledDispatch,
    intervalMs: ANNOUNCEMENT_SCHEDULE_SWEEP_INTERVAL_MS,
  },
  {
    name: "payment-reconciliation",
    run: runPaymentReconciliationSweep,
    intervalMs: RECONCILE_CHECK_INTERVAL_MS,
  },
  {
    name: "closure-reopen-reminder",
    run: () => accountClosureReminderService.sendDueReminders(),
    intervalMs: REOPEN_REMINDER_SWEEP_INTERVAL_MS,
  },
  {
    name: "account-erasure",
    run: () => accountErasureWorker.runSweep(),
    intervalMs: ERASURE_SWEEP_INTERVAL_MS,
  },
  {
    name: "commission-lifecycle",
    run: runCommissionLifecycleSweep,
    intervalMs: COMMISSION_SWEEP_INTERVAL_MS,
  },
  {
    name: "brand-payout-lifecycle",
    run: runBrandPayoutLifecycleSweep,
    intervalMs: COMMISSION_SWEEP_INTERVAL_MS,
  },
  {
    name: "outfit-offer-lifecycle",
    run: runOutfitOfferLifecycleSweep,
    intervalMs: OFFER_LIFECYCLE_INTERVAL_MS,
  },
  {
    name: "outfit-photo-cleanup",
    run: runOutfitPhotoCleanupSweep,
    intervalMs: OUTFIT_PHOTO_CLEANUP.SWEEP_INTERVAL_MS,
  },
  {
    name: "crm-subscription-renewal",
    run: runCrmSubscriptionRenewalSweep,
    intervalMs: RENEWAL_SWEEP_INTERVAL_MS,
  },
  {
    name: "crm-trial-expiry",
    run: runCrmTrialExpirySweep,
    intervalMs: TRIAL_EXPIRY_SWEEP_INTERVAL_MS,
  },
  {
    name: "crm-billing-reconciliation",
    run: runCrmBillingReconciliationSweep,
    intervalMs: INVOICE_RECONCILE_INTERVAL_MS,
  },
  {
    name: "support-auto-close",
    run: runSupportAutoCloseSweep,
    intervalMs: SUPPORT_AUTO_CLOSE_JOB_INTERVAL_MS,
  },
  {
    name: "trending-aggregation",
    run: trendingService.runAggregation,
    intervalMs: AGGREGATION_INTERVAL_MS,
  },
  {
    name: "trending-scoring",
    run: trendingService.runScoring,
    intervalMs: SCORING_INTERVAL_MS,
  },
  {
    name: "sale-scoring",
    run: saleService.runScoring,
    intervalMs: SALE_SCORING_INTERVAL_MS,
  },
  {
    name: "explore-trending-aggregation",
    run: creatorLookService.runTrendingAggregation,
    intervalMs: TRENDING_AGGREGATION_INTERVAL_MS,
  },
  {
    name: "explore-trending-scoring",
    run: creatorLookService.runTrendingScoring,
    intervalMs: TRENDING_SCORING_INTERVAL_MS,
  },
  {
    name: "explore-tag-trending-aggregation",
    run: creatorLookService.runTagTrendingAggregation,
    intervalMs: TAG_TREND_AGGREGATION_INTERVAL_MS,
  },
  {
    name: "explore-tag-trending-scoring",
    run: creatorLookService.runTagTrendingScoring,
    intervalMs: TAG_TREND_SCORING_INTERVAL_MS,
  },
  {
    name: "held-look-discovery-promotion",
    run: () => promoteHeldNewAccountLooks(),
    intervalMs: DISCOVERY_PROMOTION_INTERVAL_MS,
  },
  {
    name: "leaderboard-most-purchased",
    run: leaderboardService.runMostPurchasedRecompute,
    intervalMs: MOST_PURCHASED_RECOMPUTE_INTERVAL_MS,
  },
  {
    name: "leaderboard-trending",
    run: leaderboardService.runTrendingRecompute,
    intervalMs: TRENDING_RECOMPUTE_INTERVAL_MS,
  },
  {
    name: "leaderboard-fastest-growing",
    run: leaderboardService.runFastestGrowingRecompute,
    intervalMs: FASTEST_GROWING_RECOMPUTE_INTERVAL_MS,
  },
  {
    name: "creator-leaderboard-recompute",
    run: creatorLeaderboardService.runRecompute,
    intervalMs: CREATOR_LEADERBOARD_RECOMPUTE_INTERVAL_MS,
  },
  {
    name: "dynamic-badge-recheck",
    run: achievementService.recheckDynamicBadges,
    intervalMs: DYNAMIC_BADGE_RECHECK_INTERVAL_MS,
  },
  {
    name: "notification-retention-sweep",
    run: runNotificationRetentionSweep,
    intervalMs: NOTIFICATION_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "muse-application-photo-retention-sweep",
    run: runMuseApplicationPhotoRetentionSweep,
    intervalMs: MUSE_APPLICATION_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "muse-eligibility-notice",
    run: runMuseEligibilityNotice,
    intervalMs: MUSE_ELIGIBILITY_NOTICE_INTERVAL_MS,
  },
  {
    name: "auth-retention-sweep",
    run: runAuthRetentionSweep,
    intervalMs: AUTH_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "brand-activity-retention-sweep",
    run: runBrandActivityRetentionSweep,
    intervalMs: BRAND_ACTIVITY_RETENTION_SWEEP_INTERVAL_MS,
  },
  {
    name: "crm-counter-reconcile",
    run: recomputeCrmCounters,
    intervalMs: CRM_COUNTER_RECONCILE_INTERVAL_MS,
  },
  {
    name: "platform-metrics-snapshot",
    run: platformMetricsService.runDailySnapshot,
    intervalMs: PLATFORM_METRICS_SNAPSHOT_INTERVAL_MS,
  },
  {
    name: "impersonation-session-reap",
    run: platformImpersonationService.reapExpiredSessions,
    intervalMs: IMPERSONATION_REAP_INTERVAL_MS,
  },
  {
    name: "tag-review-sla-sweep",
    run: runTagReviewSlaSweep,
    intervalMs: TAG_REVIEW_SLA_SWEEP_INTERVAL_MS,
  },
  {
    name: "tag-review-reminder-digest",
    run: runTagReviewReminderDigest,
    intervalMs: TAG_REVIEW_REMINDER_INTERVAL_MS,
  },
  {
    name: "stale-shipment-reminder-digest",
    run: runStaleShipmentReminderDigest,
    intervalMs: STALE_SHIPMENT_REMINDER_INTERVAL_MS,
  },
  {
    name: "stale-pending-refund-sweep",
    run: runStalePendingRefundSweep,
    intervalMs: STALE_PENDING_REFUND_SWEEP_INTERVAL_MS,
  },
  {
    name: "refund-details-reminder",
    run: runRefundDetailsReminder,
    intervalMs: REFUND_DETAILS_REMINDER_INTERVAL_MS,
  },
  {
    name: "brand-selling-hold-sweep",
    run: () => sellingHoldService.recompute(),
    intervalMs: SELLING_HOLD_SWEEP_INTERVAL_MS,
  },
  {
    name: "suspension-expiry-sweep",
    run: runSuspensionExpirySweep,
    intervalMs: SUSPENSION_EXPIRY_SWEEP_INTERVAL_MS,
  },
  {
    name: "logistics-partner-tracking-poll",
    run: runPartnerTrackingPoll,
    intervalMs: PARTNER_TRACKING_POLL_INTERVAL_MS,
  },
  {
    name: "logistics-stuck-partner-booking-sweep",
    run: runStuckPartnerBookingSweep,
    intervalMs: STUCK_PARTNER_BOOKING_SWEEP_INTERVAL_MS,
  },
  {
    name: "logistics-partner-webhook-receipt-retention",
    run: runPartnerWebhookReceiptRetentionSweep,
    intervalMs: PARTNER_WEBHOOK_RECEIPT_RETENTION_INTERVAL_MS,
  },
  {
    name: "logistics-brand-return-auto-confirm",
    run: runBrandReturnAutoConfirm,
    intervalMs: BRAND_RETURN_AUTO_CONFIRM_INTERVAL_MS,
  },
  {
    name: "logistics-rider-earning-release",
    run: runRiderEarningRelease,
    intervalMs: RIDER_EARNING_RELEASE_INTERVAL_MS,
  },
  {
    name: "logistics-alerts",
    run: runLogisticsAlertSweep,
    intervalMs: LOGISTICS_ALERT_SWEEP_INTERVAL_MS,
  },
];

export const BOUNDARY_JOBS: BoundaryJob[] = [
  {
    name: "leaderboard-boundary-most-purchased",
    run: leaderboardService.runMostPurchasedRecompute,
    nextRunAt: nextIsoWeekStart,
  },
  {
    name: "leaderboard-boundary-trending",
    run: leaderboardService.runTrendingRecompute,
    nextRunAt: nextIsoWeekStart,
  },
  {
    name: "leaderboard-boundary-fastest-growing",
    run: leaderboardService.runFastestGrowingRecompute,
    nextRunAt: nextIsoWeekStart,
  },
  {
    name: "creator-leaderboard-boundary-recompute",
    run: creatorLeaderboardService.runRecompute,
    nextRunAt: nextIsoWeekStart,
  },
  {
    name: "creator-competition-boundary-settlement",
    run: creatorCompetitionService.runWeeklySettlement,
    nextRunAt: nextIsoWeekStart,
  },
];

import logger from "#lib/winston.utils.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import { STREAM_MAX_LEN } from "./event-bus.constants.js";
import type { DomainEvent, DomainEventPayloads } from "./event-bus.types.js";
import { serializeEventPayload } from "./event-bus.utils.js";

export const DomainEvents = {
  USER_CREATED: "user.created",
  USER_DELETED: "user.deleted",
  USER_EMAIL_VERIFIED: "user.email.verified",
  USER_PASSWORD_RESET: "user.password.reset",
  BRAND_OWNER_REGISTERED: "brand.owner.registered",
  CREATOR_APPROVED: "creator.approved",
  MUSE_APPLICATION_MORE_INFO_REQUESTED: "muse.application.more_info_requested",
  MUSE_APPLICATION_INVITED: "muse.application.invited",
  MUSE_ELIGIBILITY_REACHED: "muse.eligibility.reached",
  ADMIN_REGISTERED: "admin.registered",
  LOOK_CREATED: "look.created",
  LOOK_LIKED: "look.liked",
  LOOK_UNLIKED: "look.unliked",
  LOOK_SAVED: "look.saved",
  LOOK_COMMENTED: "look.commented",
  LOOK_COMMENT_REPLIED: "look.comment.replied",
  LOOK_VIEWED: "look.viewed",
  USER_FOLLOWED: "user.followed",
  USER_UNFOLLOWED: "user.unfollowed",
  BRAND_FOLLOWED: "brand.followed",
  BRAND_UNFOLLOWED: "brand.unfollowed",
  LEADERBOARD_BRAND_UPDATED: "leaderboard.brand.updated",
  LEADERBOARD_CREATOR_UPDATED: "leaderboard.creator.updated",
  PRODUCT_PURCHASED: "product.purchased",
  PRODUCT_TAGGED: "product.tagged",
  PRODUCT_TAG_SUBMITTED: "product.tag.submitted",
  PRODUCT_TAG_APPROVED: "product.tag.approved",
  PRODUCT_TAG_REJECTED: "product.tag.rejected",
  PRODUCT_TAG_REVOKED: "product.tag.revoked",
  TAG_REVIEW_REMINDER_DUE: "tag.review.reminder.due",
  SALE_GENERATED: "sale.generated",
  ACHIEVEMENT_UNLOCKED: "achievement.unlocked",
  LEVEL_UP: "user.leveled_up",
  BRAND_APPLICATION_SUBMITTED: "brand.application.submitted",
  ORDER_STATUS_CHANGED: "order.status.changed",
  ORDER_REFUND_UPDATED: "order.refund.updated",
  PRODUCT_REVIEWED: "product.reviewed",
  WITHDRAW_REQUEST_STATUS_CHANGED: "withdraw.request.status.changed",
  NOTIFICATION_CREATED: "notification.created",
  NOTIFICATION_UPDATED: "notification.updated",
  CHAT_SETTINGS_UPDATED: "chat.settings.updated",
  CHAT_BLOCK_LIST_UPDATED: "chat.block-list.updated",
  MESSAGE_CREATED: "message.created",
  CONVERSATION_MEMBER_REMOVED: "conversation.member.removed",
  PRESENCE_CHANGED: "presence.changed",
  CRM_ITEM_ASSIGNED: "crm.item.assigned",
  CRM_TICKET_CREATED: "crm.ticket.created",
  CRM_MEMBER_JOINED: "crm.member.joined",
  CRM_MEMBERSHIP_ENDED: "crm.membership.ended",
  BRAND_STAFF_ACCESS_CHANGED: "brand.staff.access.changed",
  BRAND_STAFF_PRICE_DROPPED: "brand.staff.price.dropped",
  CRM_INVOICE_OPENED: "crm.invoice.opened",
  CRM_SUBSCRIPTION_LAPSED: "crm.subscription.lapsed",
  SUPPORT_TICKET_CREATED: "support.ticket.created",
  SUPPORT_TICKET_ASSIGNED: "support.ticket.assigned",
  SUPPORT_TICKET_STAFF_REPLIED: "support.ticket.staff_replied",
  SUPPORT_TICKET_CUSTOMER_REPLIED: "support.ticket.customer_replied",
  SUPPORT_TICKET_RESOLVED: "support.ticket.resolved",
  COUPON_APPROVAL_REQUESTED: "coupon.approval.requested",
  COUPON_BUDGET_ALERT: "coupon.budget.alert",
  COUPON_REDEMPTION_FLAGGED: "coupon.redemption.flagged",
  USER_SUSPENDED: "user.suspended",
  USER_UNSUSPENDED: "user.unsuspended",
  USER_BANNED: "user.banned",
  BRAND_SUSPENDED: "brand.suspended",
  BRAND_UNSUSPENDED: "brand.unsuspended",
} as const;

// A Redis hiccup must never fail the caller's request (like/comment/follow/etc.) — log and move on,
// the same best-effort treatment the rest of the codebase already gives Redis (cache, rate limit).
const publishDomainEvent = async <E extends DomainEvent>(
  event: E,
  payload: DomainEventPayloads[E],
): Promise<void> => {
  try {
    await redis.xadd(
      redisKeys.stream(event),
      "MAXLEN",
      "~",
      STREAM_MAX_LEN,
      "*",
      "payload",
      serializeEventPayload(payload),
    );
  } catch (error) {
    logger.error(`Failed to publish domain event ${event}: ${describeError(error)}`);
  }
};

export const eventBus = {
  publish: publishDomainEvent,
};

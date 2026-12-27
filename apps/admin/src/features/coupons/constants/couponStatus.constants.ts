import type { StatusDescription } from "@outfiqe/components";

import type { CouponRedemption, CouponStatusValue } from "../api/couponsSchemas";

export const COUPON_STATUS_DESCRIPTION: Record<CouponStatusValue, StatusDescription> = {
  ACTIVE: { label: "Active", tone: "positive" },
  PAUSED: { label: "Paused", tone: "neutral" },
  ARCHIVED: { label: "Archived", tone: "negative" },
};

export const REDEMPTION_STATUS_DESCRIPTION: Record<CouponRedemption["status"], StatusDescription> =
  {
    CONSUMED: { label: "Consumed", tone: "positive" },
    RELEASED: { label: "Released", tone: "negative" },
  };

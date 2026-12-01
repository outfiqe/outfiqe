import { Button } from "@outfiqe/design-system";

import { cn } from "@/shared/lib/cn";
import { formatRupees } from "@/shared/lib/formatRupees";

import { ACTION_NEEDED_SURFACE_CLASS_NAME } from "../constants/actionNeededSurface";
import { jumpToRefundDetails } from "../utils/refundDetailsJump.utils";

type RefundDetailsActionBannerProps = {
  amountAwaitingDetails: number;
};

export const RefundDetailsActionBanner = ({
  amountAwaitingDetails,
}: RefundDetailsActionBannerProps) => (
  <section
    aria-label="Refund details needed"
    className={cn(
      "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4",
      ACTION_NEEDED_SURFACE_CLASS_NAME,
    )}
  >
    <p className="text-sm font-semibold text-foreground">
      Tell us where to send your {formatRupees(amountAwaitingDetails)} refund
    </p>
    <Button size="sm" onClick={jumpToRefundDetails}>
      Add refund details
    </Button>
  </section>
);

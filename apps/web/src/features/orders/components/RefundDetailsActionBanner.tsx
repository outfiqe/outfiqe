"use client";

import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import { cn } from "@/shared/lib/cn";
import { formatRupees } from "@/shared/lib/formatRupees";

import type { MyRefundDestination } from "../api/refundSchemas";
import { ACTION_NEEDED_SURFACE_CLASS_NAME } from "../constants/actionNeededSurface";
import { RefundDetailsModal } from "./RefundDetailsModal";

type RefundDetailsActionBannerProps = {
  orderId: string;
  refundDestination: MyRefundDestination;
};

export const RefundDetailsActionBanner = ({
  orderId,
  refundDestination,
}: RefundDetailsActionBannerProps) => {
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <section
      aria-label="Refund details needed"
      className={cn(
        "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4",
        ACTION_NEEDED_SURFACE_CLASS_NAME,
      )}
    >
      <p className="text-sm font-semibold text-foreground">
        Tell us where to send your {formatRupees(refundDestination.amountAwaitingDetails)} refund
      </p>
      <Button size="sm" onClick={() => setIsFormOpen(true)}>
        Add refund details
      </Button>
      {isFormOpen && (
        <RefundDetailsModal
          orderId={orderId}
          refundDestination={refundDestination}
          onClose={() => setIsFormOpen(false)}
        />
      )}
    </section>
  );
};

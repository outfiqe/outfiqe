"use client";

import { Button } from "@outfiqe/design-system";
import { RefundDestinationKind } from "@outfiqe/types";
import { useId, useState } from "react";

import type { MyRefundDestination } from "../api/refundSchemas";
import { REFUND_DESTINATION_KIND_LABELS } from "../constants/refundLabels";
import { RefundDetailsModal } from "./RefundDetailsModal";

type RefundDetailsCardProps = {
  orderId: string;
  refundDestination: MyRefundDestination;
};

const describeSavedDestination = ({
  kind,
  walletId,
  bankName,
  accountNumberLast4,
}: NonNullable<MyRefundDestination["destination"]>) =>
  kind === RefundDestinationKind.BANK
    ? `${bankName ?? "Bank"} account ending ${accountNumberLast4 ?? ""}`
    : `${REFUND_DESTINATION_KIND_LABELS[kind]} ${walletId ?? ""}`;

export const RefundDetailsCard = ({ orderId, refundDestination }: RefundDetailsCardProps) => {
  const { canEdit, destination } = refundDestination;
  const [isChanging, setIsChanging] = useState(false);
  const headingId = useId();

  if (destination === null) return null;

  return (
    <section aria-labelledby={headingId} className="mt-4 rounded-2xl border border-border p-5">
      <h2 id={headingId} className="font-display text-base font-extrabold text-foreground">
        Refund account
      </h2>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm">
        <span className="text-foreground">{describeSavedDestination(destination)}</span>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={() => setIsChanging(true)}>
            Change
          </Button>
        )}
      </div>
      {isChanging && (
        <RefundDetailsModal
          orderId={orderId}
          refundDestination={refundDestination}
          onClose={() => setIsChanging(false)}
        />
      )}
    </section>
  );
};

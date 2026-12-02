"use client";

import { Modal } from "@outfiqe/design-system";

import { formatRupees } from "@/shared/lib/formatRupees";

import type { MyRefundDestination } from "../api/refundSchemas";
import { RefundDetailsForm } from "./RefundDetailsForm";

const NOTHING_AWAITING_DETAILS = 0;
const CHANGE_ACCOUNT_TITLE = "Change your refund account";

type RefundDetailsModalProps = {
  orderId: string;
  refundDestination: MyRefundDestination;
  onClose: () => void;
};

export const RefundDetailsModal = ({
  orderId,
  refundDestination,
  onClose,
}: RefundDetailsModalProps) => {
  const { amountAwaitingDetails } = refundDestination;
  const title =
    amountAwaitingDetails > NOTHING_AWAITING_DETAILS
      ? `Where should we send your ${formatRupees(amountAwaitingDetails)} refund?`
      : CHANGE_ACCOUNT_TITLE;

  return (
    <Modal open onClose={onClose} title={title}>
      <RefundDetailsForm
        orderId={orderId}
        refundDestination={refundDestination}
        onSaved={onClose}
      />
    </Modal>
  );
};

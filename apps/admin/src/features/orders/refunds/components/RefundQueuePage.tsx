import { RecordList } from "@outfiqe/components";
import { formatRupees } from "@outfiqe/utils";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { RefundQueueItem } from "../api/refundsSchemas";
import { TRANSFER_REFERENCE_MIN_LENGTH } from "../constants/refundLabels";
import { useInfiniteRefundQueue } from "../hooks/useInfiniteRefundQueue";
import { useMarkRefundPaid } from "../hooks/useMarkRefundPaid";
import { RefundQueueCard } from "./RefundQueueCard";

const REFUND_NOUN = { singular: "refund", plural: "refunds" };

const validateTransferReference = (trimmedValue: string) =>
  trimmedValue.length < TRANSFER_REFERENCE_MIN_LENGTH
    ? "Enter the reference from your bank or wallet transfer."
    : null;

export const RefundQueuePage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageOrders = canUse(PLATFORM_MANAGE_PERMISSION.ORDERS);
  const {
    data: refundQueue,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteRefundQueue();
  const markPaid = useMarkRefundPaid();
  const [refundBeingPaid, setRefundBeingPaid] = useState<RefundQueueItem | null>(null);
  const refunds = refundQueue?.pages.flatMap((page) => page.items) ?? [];

  const confirmRefundPaid = (transferReference: string) => {
    if (!refundBeingPaid) return;
    markPaid.mutate(
      { refundId: refundBeingPaid.id, transferReference },
      { onSuccess: () => setRefundBeingPaid(null) },
    );
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Refunds to pay</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Refunds that couldn&apos;t go back automatically. Send the money, then mark each one paid
        with the transfer reference.
      </p>

      <div className="mt-6">
        <RecordList
          label="Refunds to pay"
          noun={REFUND_NOUN}
          records={refunds}
          isLoading={isLoading}
          errorMessage={error ? "Couldn't load refunds." : null}
          onRetry={() => void refetch()}
          emptyMessage="No refunds waiting to be paid."
          hasMore={hasNextPage}
          isLoadingMore={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
          renderRecord={(refund) => (
            <RefundQueueCard
              refund={refund}
              canManage={canManageOrders}
              onMarkPaid={setRefundBeingPaid}
            />
          )}
        />
      </div>

      <TextPromptModal
        key={refundBeingPaid?.id ?? "none"}
        open={refundBeingPaid !== null}
        title="Mark refund as paid"
        description={
          refundBeingPaid
            ? `Confirm you sent ${formatRupees(refundBeingPaid.totalAmount)} to ${refundBeingPaid.customerName}.`
            : undefined
        }
        label="Transfer reference"
        validate={validateTransferReference}
        confirmLabel="Mark as paid"
        pendingLabel="Saving…"
        isPending={markPaid.isPending}
        onConfirm={confirmRefundPaid}
        onCancel={() => setRefundBeingPaid(null)}
      />
    </div>
  );
};

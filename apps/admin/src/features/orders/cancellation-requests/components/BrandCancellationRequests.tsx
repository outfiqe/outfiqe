import { RecordList, RecordRow } from "@outfiqe/components";
import { Button, ConfirmModal } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { CancellationRequest } from "../api/cancellationRequestsSchemas";
import { CANCELLATION_REJECTION_NOTE_MIN_LENGTH } from "../constants/cancellationRequestLabels";
import { useDecideCancellationRequest } from "../hooks/useDecideCancellationRequest";
import { useInfiniteCancellationRequests } from "../hooks/useInfiniteCancellationRequests";

const SHORT_ORDER_ID_LENGTH = 8;
const CANCELLATION_REQUEST_NOUN = {
  singular: "cancellation request",
  plural: "cancellation requests",
};

const toShortOrderId = (orderId: string) => orderId.slice(0, SHORT_ORDER_ID_LENGTH).toUpperCase();

const validateRejectionNote = (trimmedValue: string) =>
  trimmedValue.length < CANCELLATION_REJECTION_NOTE_MIN_LENGTH ? "Tell the brand why." : null;

export const BrandCancellationRequests = () => {
  const { canUse } = usePlatformPermissions();
  const canManageOrders = canUse(PLATFORM_MANAGE_PERMISSION.ORDERS);
  const {
    data: requestPages,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteCancellationRequests();
  const decide = useDecideCancellationRequest();
  const [requestBeingApproved, setRequestBeingApproved] = useState<CancellationRequest | null>(
    null,
  );
  const [requestBeingRejected, setRequestBeingRejected] = useState<CancellationRequest | null>(
    null,
  );
  const requests =
    requestPages?.pages
      .flatMap((page) => page.items)
      .map((request) => ({ ...request, id: request.fulfilmentGroupId })) ?? [];

  const confirmApproval = () => {
    if (!requestBeingApproved) return;
    decide.mutate(
      { fulfilmentGroupId: requestBeingApproved.fulfilmentGroupId, isApproved: true },
      { onSettled: () => setRequestBeingApproved(null) },
    );
  };

  const confirmRejection = (note: string) => {
    if (!requestBeingRejected) return;
    decide.mutate(
      { fulfilmentGroupId: requestBeingRejected.fulfilmentGroupId, isApproved: false, note },
      { onSuccess: () => setRequestBeingRejected(null) },
    );
  };

  return (
    <section aria-labelledby="brand-cancellation-requests-heading" className="mt-6">
      <h2
        id="brand-cancellation-requests-heading"
        className="font-display text-lg font-bold text-foreground"
      >
        Shipments brands want to cancel
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Approving refunds the customer for everything left in that shipment and cancels it.
        Declining lets the brand carry on.
      </p>

      <div className="mt-3">
        <RecordList
          label="Cancellation requests"
          noun={CANCELLATION_REQUEST_NOUN}
          records={requests}
          isLoading={isLoading}
          errorMessage={error ? "Couldn't load cancellation requests." : null}
          onRetry={() => void refetch()}
          emptyMessage="No cancellation requests right now."
          hasMore={hasNextPage}
          isLoadingMore={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
          renderRecord={(request) => {
            const { orderId, brandName, reason, requestedAt, remainingAmount, items } = request;

            return (
              <RecordRow
                title={`Order #${toShortOrderId(orderId)} · ${brandName}`}
                details={
                  <>
                    <span className="block">
                      Rs. {remainingAmount.toLocaleString()} left to refund · asked{" "}
                      {formatDateTime(requestedAt)}
                    </span>
                    <span className="block text-foreground">Reason: {reason}</span>
                  </>
                }
                actions={
                  <>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/orders/$orderId" params={{ orderId }}>
                        Open order
                      </Link>
                    </Button>
                    {canManageOrders && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => setRequestBeingApproved(request)}
                          disabled={decide.isPending}
                        >
                          Approve and refund
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRequestBeingRejected(request)}
                          disabled={decide.isPending}
                        >
                          Decline
                        </Button>
                      </>
                    )}
                  </>
                }
                footer={
                  <ul className="space-y-0.5 text-foreground">
                    {items.map((item) => (
                      <li key={item.orderItemId}>
                        {item.productName} · {item.sizeLabel} × {item.qty - item.refundedQty}
                      </li>
                    ))}
                  </ul>
                }
              />
            );
          }}
        />
      </div>

      <ConfirmModal
        open={requestBeingApproved !== null}
        title="Cancel this shipment and refund?"
        description={
          requestBeingApproved
            ? `Refund Rs. ${requestBeingApproved.remainingAmount.toLocaleString()} to the customer for ${requestBeingApproved.brandName}'s part of order #${toShortOrderId(requestBeingApproved.orderId)}. This cannot be undone.`
            : undefined
        }
        confirmLabel="Approve and refund"
        pendingLabel="Refunding…"
        destructive
        isPending={decide.isPending}
        onConfirm={confirmApproval}
        onCancel={() => setRequestBeingApproved(null)}
      />

      <TextPromptModal
        key={requestBeingRejected?.fulfilmentGroupId ?? "none"}
        open={requestBeingRejected !== null}
        title="Decline cancellation"
        label="Note for the brand"
        validate={validateRejectionNote}
        confirmLabel="Decline"
        pendingLabel="Saving…"
        isPending={decide.isPending}
        onConfirm={confirmRejection}
        onCancel={() => setRequestBeingRejected(null)}
      />
    </section>
  );
};

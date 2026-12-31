import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { formatDateTime, formatRupees } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { BrandCancellationRequests } from "../../cancellation-requests/components/BrandCancellationRequests";
import {
  UNAVAILABLE_ITEM_STATUSES,
  type UnavailableItemRequest,
  type UnavailableItemStatus,
} from "../api/unavailableItemsSchemas";
import {
  REJECTION_NOTE_MIN_LENGTH,
  UNAVAILABLE_ITEM_STATUS_DESCRIPTION,
} from "../constants/unavailableItemLabels";
import { useDecideUnavailableItem } from "../hooks/useDecideUnavailableItem";
import { useInfiniteUnavailableItems } from "../hooks/useInfiniteUnavailableItems";

const [DEFAULT_STATUS] = UNAVAILABLE_ITEM_STATUSES;
const UNAVAILABLE_STATUS_FILTER = oneOfFilter<UnavailableItemStatus>(
  [...UNAVAILABLE_ITEM_STATUSES],
  DEFAULT_STATUS,
);
const AWAITING_REVIEW_STATUS: UnavailableItemStatus = "PENDING";
const STATUS_FILTER_OPTIONS = UNAVAILABLE_ITEM_STATUSES.map((value) => ({
  value,
  label: UNAVAILABLE_ITEM_STATUS_DESCRIPTION[value].label,
}));
const REPORT_NOUN = { singular: "report", plural: "reports" };
const EMPTY_MESSAGE: Record<UnavailableItemStatus, string> = {
  PENDING: "No reports waiting for review.",
  APPROVED: "No approved reports yet.",
  REJECTED: "No rejected reports.",
};

const validateRejectionNote = (trimmedValue: string) =>
  trimmedValue.length < REJECTION_NOTE_MIN_LENGTH ? "Tell the brand why." : null;

export const UnavailableItemsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageOrders = canUse(PLATFORM_MANAGE_PERMISSION.ORDERS);
  const [status, setStatus] = useSearchFilter("status", UNAVAILABLE_STATUS_FILTER);
  const {
    data: unavailableItemPages,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteUnavailableItems(status);
  const decide = useDecideUnavailableItem();
  const [requestBeingRejected, setRequestBeingRejected] = useState<UnavailableItemRequest | null>(
    null,
  );
  const requests = unavailableItemPages?.pages.flatMap((page) => page.items) ?? [];

  const confirmRejection = (note: string) => {
    if (!requestBeingRejected) return;
    decide.mutate(
      { requestId: requestBeingRejected.id, isApproved: false, note },
      { onSuccess: () => setRequestBeingRejected(null) },
    );
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">
        Items brands can&apos;t supply
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Approving refunds the customer for those units. Rejecting tells the brand to send them.
      </p>

      <BrandCancellationRequests />

      <h2 className="mt-8 font-display text-lg font-bold text-foreground">Unavailable items</h2>
      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={status}
          onChange={setStatus}
        />
      </RecordToolbar>

      <RecordList
        label="Unavailable items"
        noun={REPORT_NOUN}
        records={requests}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load reports." : null}
        onRetry={() => void refetch()}
        emptyMessage={EMPTY_MESSAGE[status]}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={(request) => {
          const {
            id,
            orderId,
            brandName,
            productName,
            sizeLabel,
            qty,
            unitPrice,
            reason,
            decisionNote,
            createdAt,
          } = request;
          const isAwaitingReview = request.status === AWAITING_REVIEW_STATUS;

          return (
            <RecordRow
              title={`${brandName}: ${productName} · ${sizeLabel} × ${qty}`}
              details={
                <>
                  <span className="block">
                    {formatRupees(unitPrice * qty)} · {formatDateTime(createdAt)}
                  </span>
                  <span className="block text-foreground">{reason}</span>
                  {decisionNote && <span className="block">Our note: {decisionNote}</span>}
                </>
              }
              trailing={<StatusBadge {...UNAVAILABLE_ITEM_STATUS_DESCRIPTION[request.status]} />}
              actions={
                <>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/orders/$orderId" params={{ orderId }}>
                      Open order
                    </Link>
                  </Button>
                  {canManageOrders && isAwaitingReview && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => decide.mutate({ requestId: id, isApproved: true })}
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
                        Reject
                      </Button>
                    </>
                  )}
                </>
              }
            />
          );
        }}
      />

      <TextPromptModal
        key={requestBeingRejected?.id ?? "none"}
        open={requestBeingRejected !== null}
        title="Reject report"
        label="Note for the brand"
        validate={validateRejectionNote}
        confirmLabel="Reject"
        pendingLabel="Saving…"
        isPending={decide.isPending}
        onConfirm={confirmRejection}
        onCancel={() => setRequestBeingRejected(null)}
      />
    </div>
  );
};

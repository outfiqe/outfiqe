import {
  formatRupees,
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
  WITHDRAW_REQUEST_STATUS_DESCRIPTION,
} from "@outfiqe/components";
import { Button, ConfirmModal, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { bankAccountsAdminApi } from "@/features/bank-accounts/api/bankAccountsApi";
import type { RevealedBankAccount } from "@/features/bank-accounts/api/bankAccountsSchemas";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { withdrawRequestsApi } from "../api/withdrawRequestsApi";
import type { WithdrawRequestStatusValue } from "../api/withdrawRequestsSchemas";
import { WITHDRAW_REQUESTS_QUERY_KEY } from "../constants/withdrawRequestsQueryKeys";
import { useInfiniteWithdrawRequests } from "../hooks/useInfiniteWithdrawRequests";
import { useWithdrawRequestCounts } from "../hooks/useWithdrawRequestCounts";

const TABS: WithdrawRequestStatusValue[] = [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "PAID",
  "REJECTED",
];
const WITHDRAW_REQUESTS_STATUS_FILTER = oneOfFilter<WithdrawRequestStatusValue>(TABS, "PENDING");

const WITHDRAW_REQUEST_NOUN = { singular: "request", plural: "requests" };

const OWNER_TYPE_LABEL: Record<string, string> = {
  CREATOR: "Person",
  BUSINESS: "Business",
};

const CROSS_CHECK_CONFIRM_MESSAGE =
  "This is the first payout to this bank account. Confirm the identity/bank-name cross-check to approve it.";

export const WithdrawRequestsListSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManageWithdrawals = canUse(PLATFORM_MANAGE_PERMISSION.WITHDRAWALS);
  const [tab, setTab] = useSearchFilter("status", WITHDRAW_REQUESTS_STATUS_FILTER);
  const [crossCheckTargetId, setCrossCheckTargetId] = useState<string | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [markPaidTargetId, setMarkPaidTargetId] = useState<string | null>(null);
  const [revealedById, setRevealedById] = useState<Record<string, RevealedBankAccount>>({});
  const { searchText, setSearchText, searchTerm } = useRecordSearch();

  const {
    data: requestsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteWithdrawRequests(tab, searchTerm);
  const requests = requestsQuery?.pages.flatMap((page) => page.items) ?? [];
  const { data: statusCounts } = useWithdrawRequestCounts(searchTerm);
  const statusFilterOptions = TABS.map((status) => ({
    value: status,
    label: WITHDRAW_REQUEST_STATUS_DESCRIPTION[status].label,
    count: statusCounts?.[status],
  }));

  const approve = useApiMutation({
    successMessage: "Withdrawal approved.",
    mutationFn: ({
      id,
      identityCrossCheckConfirmed,
    }: {
      id: string;
      identityCrossCheckConfirmed?: boolean;
    }) => withdrawRequestsApi.approve(id, identityCrossCheckConfirmed),
    invalidateKeys: [WITHDRAW_REQUESTS_QUERY_KEY],
    onSuccess: () => setCrossCheckTargetId(null),
    onError: (mutationError, variables) => {
      if (
        mutationError instanceof ApiClientError &&
        mutationError.code === "IDENTITY_CROSS_CHECK_REQUIRED"
      ) {
        setCrossCheckTargetId(variables.id);
        return;
      }
      toast.error(getErrorMessage(mutationError));
    },
  });

  const reject = useApiMutation({
    successMessage: "Withdrawal rejected.",
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      withdrawRequestsApi.reject(id, reason),
    invalidateKeys: [WITHDRAW_REQUESTS_QUERY_KEY],
    onSuccess: () => setRejectTargetId(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const markPaid = useApiMutation({
    successMessage: "Withdrawal marked as paid.",
    mutationFn: ({ id, referenceNote }: { id: string; referenceNote: string }) =>
      withdrawRequestsApi.markPaid(id, referenceNote),
    invalidateKeys: [WITHDRAW_REQUESTS_QUERY_KEY],
    onSuccess: () => setMarkPaidTargetId(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const reveal = useApiMutation({
    mutationFn: ({ bankAccountId, ownerType }: { bankAccountId: string; ownerType: string }) =>
      bankAccountsAdminApi.reveal(ownerType === "CREATOR" ? "CREATOR" : "BUSINESS", bankAccountId),
    onSuccess: (revealed, { bankAccountId }) =>
      setRevealedById((current) => ({ ...current, [bankAccountId]: revealed })),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const isActing = approve.isPending || reject.isPending || markPaid.isPending;

  return (
    <div>
      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search withdraw requests",
          placeholder: "Person or brand name",
        }}
      >
        <RecordFilterChips
          label="Filter by status"
          options={statusFilterOptions}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Withdraw requests"
        noun={WITHDRAW_REQUEST_NOUN}
        records={requests}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load requests." : null}
        onRetry={() => void refetch()}
        emptyMessage={searchTerm ? `No requests match "${searchTerm}".` : "Nothing here right now."}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={({
          id,
          ownerType,
          ownerName,
          source,
          bankAccountId,
          bankAccountLast4,
          qrCodeImageUrl,
          amount,
          status,
          rejectionReason,
          referenceNote,
          requiresSecondSignOff,
          firstApprovedById,
          createdAt,
        }) => {
          const revealed = revealedById[bankAccountId];

          return (
            <RecordRow
              title={`${OWNER_TYPE_LABEL[ownerType]}: ${ownerName}`}
              details={
                <>
                  <span className="block">
                    {formatRupees(amount)} · Bank account ••••{" "}
                    {revealed?.accountNumber ?? bankAccountLast4} · {formatDate(createdAt)}
                  </span>
                  {status === "UNDER_REVIEW" && requiresSecondSignOff && (
                    <span className="block font-medium text-foreground">
                      {firstApprovedById
                        ? "Signed off once — needs a different admin to approve."
                        : "Above the standard limit — needs sign-off from two admins."}
                    </span>
                  )}
                  {status === "REJECTED" && rejectionReason && (
                    <span className="block text-destructive">Reason: {rejectionReason}</span>
                  )}
                  {status === "PAID" && referenceNote && (
                    <span className="block">Reference: {referenceNote}</span>
                  )}
                </>
              }
              trailing={
                <>
                  <StatusBadge {...WITHDRAW_REQUEST_STATUS_DESCRIPTION[status]} />
                  {source === "ACCOUNT_CLOSURE" && (
                    <StatusBadge label="Account closure" tone="neutral" />
                  )}
                </>
              }
              actions={
                canManageWithdrawals && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reveal.mutate({ bankAccountId, ownerType })}
                      disabled={reveal.isPending || !bankAccountId}
                      isLoading={
                        reveal.isPending && reveal.variables?.bankAccountId === bankAccountId
                      }
                    >
                      {revealed ? "Refresh bank details" : "View bank details"}
                    </Button>
                    {(status === "PENDING" || status === "UNDER_REVIEW") && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => approve.mutate({ id })}
                          disabled={isActing}
                          isLoading={approve.isPending && approve.variables?.id === id}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRejectTargetId(id)}
                          disabled={isActing}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {status === "APPROVED" && (
                      <Button size="sm" onClick={() => setMarkPaidTargetId(id)} disabled={isActing}>
                        Mark paid
                      </Button>
                    )}
                  </>
                )
              }
              footer={
                qrCodeImageUrl && (
                  <a
                    href={qrCodeImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block"
                  >
                    <img
                      src={qrCodeImageUrl}
                      alt={`${ownerName}'s bank QR code`}
                      className="size-32 rounded-lg border border-border object-cover"
                    />
                  </a>
                )
              }
            />
          );
        }}
      />

      <ConfirmModal
        open={crossCheckTargetId !== null}
        title="Confirm identity cross-check"
        description={CROSS_CHECK_CONFIRM_MESSAGE}
        confirmLabel="Confirm and approve"
        isPending={approve.isPending}
        onConfirm={() => {
          if (crossCheckTargetId) {
            approve.mutate({ id: crossCheckTargetId, identityCrossCheckConfirmed: true });
          }
        }}
        onCancel={() => setCrossCheckTargetId(null)}
      />
      <TextPromptModal
        open={rejectTargetId !== null}
        title="Reject withdrawal request"
        label="Reason for rejecting this request"
        confirmLabel="Reject"
        pendingLabel="Rejecting…"
        isPending={reject.isPending}
        onConfirm={(reason) => {
          if (rejectTargetId) reject.mutate({ id: rejectTargetId, reason });
        }}
        onCancel={() => setRejectTargetId(null)}
      />
      <TextPromptModal
        open={markPaidTargetId !== null}
        title="Mark withdrawal request paid"
        label="Payment reference (transaction id, note)"
        confirmLabel="Mark paid"
        pendingLabel="Saving…"
        isPending={markPaid.isPending}
        onConfirm={(referenceNote) => {
          if (markPaidTargetId) markPaid.mutate({ id: markPaidTargetId, referenceNote });
        }}
        onCancel={() => setMarkPaidTargetId(null)}
      />
    </div>
  );
};

import { Badge, Button, ConfirmModal, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { CardRowSkeleton } from "@/components/CardRowSkeleton";
import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { bankAccountsAdminApi } from "@/features/bank-accounts/api/bankAccountsApi";
import type { RevealedBankAccount } from "@/features/bank-accounts/api/bankAccountsSchemas";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { DEFAULT_SKELETON_ROW_COUNT } from "@/lib/skeletons";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { withdrawRequestsApi } from "../api/withdrawRequestsApi";
import type { WithdrawRequestStatusValue } from "../api/withdrawRequestsSchemas";
import { useInfiniteWithdrawRequests } from "../hooks/useInfiniteWithdrawRequests";

const TABS: WithdrawRequestStatusValue[] = [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "PAID",
  "REJECTED",
];
const WITHDRAW_REQUESTS_STATUS_FILTER = oneOfFilter<WithdrawRequestStatusValue>(TABS, "PENDING");

const STATUS_TONE: Record<WithdrawRequestStatusValue, "neutral" | "positive" | "negative"> = {
  PENDING: "neutral",
  UNDER_REVIEW: "neutral",
  APPROVED: "positive",
  PAID: "positive",
  REJECTED: "negative",
};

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

  const {
    data: requestsQuery,
    isLoading,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteWithdrawRequests(tab);
  const requests = requestsQuery?.pages.flatMap((page) => page.items) ?? [];

  const WITHDRAW_REQUESTS_QUERY_KEY = ["withdraw-requests"];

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
      <div className="flex flex-wrap gap-2">
        {TABS.map((status) => (
          <button
            key={status}
            onClick={() => setTab(status)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === status
                ? "bg-foreground text-background"
                : "border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {status.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {isLoading &&
          Array.from({ length: DEFAULT_SKELETON_ROW_COUNT }).map((_, index) => (
            <CardRowSkeleton
              key={index}
              textLineCount={1}
              actions={[
                { label: "Approve", size: "sm", variant: "default" },
                { label: "Reject", size: "sm" },
              ]}
            />
          ))}
        {error && <p className="text-sm text-destructive">Couldn&apos;t load requests.</p>}
        {!isLoading && !error && requests.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing here right now.</p>
        )}

        {requests.map((request) => {
          const {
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
          } = request;
          const revealed = revealedById[bankAccountId];

          return (
            <div key={id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-foreground">
                      {OWNER_TYPE_LABEL[ownerType]}: {ownerName}
                    </h3>
                    <Badge tone={STATUS_TONE[status]} showDot={false}>
                      {status.replace("_", " ")}
                    </Badge>
                    {source === "ACCOUNT_CLOSURE" && (
                      <Badge tone="neutral" showDot={false}>
                        Account closure
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Rs. {amount.toLocaleString()} · Bank account ••••{" "}
                    {revealed?.accountNumber ?? bankAccountLast4} · {formatDate(createdAt)}
                  </p>
                  {status === "UNDER_REVIEW" && requiresSecondSignOff && (
                    <p className="mt-1 text-sm text-amber-700">
                      {firstApprovedById
                        ? "Signed off once — needs a different admin to approve."
                        : "Above the standard limit — needs sign-off from two admins."}
                    </p>
                  )}
                  {status === "REJECTED" && rejectionReason && (
                    <p className="mt-1 text-sm text-destructive">Reason: {rejectionReason}</p>
                  )}
                  {status === "PAID" && referenceNote && (
                    <p className="mt-1 text-sm text-muted-foreground">Reference: {referenceNote}</p>
                  )}
                </div>

                {canManageWithdrawals && (
                  <div className="flex gap-2">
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
                  </div>
                )}
              </div>

              {qrCodeImageUrl && (
                <a
                  href={qrCodeImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block"
                >
                  <img
                    src={qrCodeImageUrl}
                    alt={`${ownerName}'s bank QR code`}
                    className="size-32 rounded-lg border border-border object-cover"
                  />
                </a>
              )}
            </div>
          );
        })}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>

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

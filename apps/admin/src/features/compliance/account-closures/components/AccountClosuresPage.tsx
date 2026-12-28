import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Badge, Button } from "@outfiqe/design-system";
import { useApiMutation, useInfiniteCursorPage } from "@outfiqe/hooks";
import type {
  AccountClosureSource,
  AccountClosureStatus,
  AdminAccountClosureRequestView,
} from "@outfiqe/types";
import { formatDateTime, toTitleCase } from "@outfiqe/utils";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";
import { accountClosuresApi, CLOSURE_STATUS_VALUES } from "../api/accountClosuresApi";
import { getFinalPayoutErrorMessage } from "../utils/finalPayoutError.utils";
import type { Resolution } from "./closureResolution.types";
import { ClosureResolutionModal } from "./ClosureResolutionModal";
import { FinalPayoutModal } from "./FinalPayoutModal";

const CLOSURES_KEY = [COMPLIANCE_QUERY_ROOT, "account-closures"] as const;
const STATUS_FILTER = oneOfFilter<AccountClosureStatus>(CLOSURE_STATUS_VALUES, "PENDING");

const STATUS_LABELS: Record<AccountClosureStatus, string> = {
  PENDING: "Waiting",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REOPENED: "Reopened",
};

const STATUS_OPTIONS = CLOSURE_STATUS_VALUES.map((value) => ({
  value,
  label: STATUS_LABELS[value],
}));

const SOURCE_LABELS: Record<AccountClosureSource, string> = {
  SELF_SERVICE: "Asked in account settings",
  FACEBOOK_DATA_DELETION: "Facebook data deletion",
};

type ClosureRowProps = {
  request: AdminAccountClosureRequestView;
  canManage: boolean;
  onResolve: (resolution: Resolution) => void;
  onPayOutBalance: (request: AdminAccountClosureRequestView) => void;
};

const ClosureRow = ({ request, canManage, onResolve, onPayOutBalance }: ClosureRowProps) => {
  const { user, status, source, reason, confirmationCode, requestedAt } = request;
  const { resolvedAt, resolvedByName, resolutionNote, reopenedAt } = request;
  const { balanceOwed, hasOpenFinalPayout, forfeitedBalanceAmount } = request;
  const resolutionLabel = status === "REOPENED" ? STATUS_LABELS.COMPLETED : STATUS_LABELS[status];

  return (
    <RecordRow
      title={user.name}
      details={
        <>
          <span className="block">{user.email}</span>
          <span className="block">
            {SOURCE_LABELS[source]} · {formatDateTime(requestedAt)} · Code {confirmationCode}
          </span>
          {reason && (
            <span className="block whitespace-pre-wrap text-foreground">Reason: {reason}</span>
          )}
          {status !== "PENDING" && (
            <span className="block">
              {resolutionLabel} {formatDateTime(resolvedAt)}
              {resolvedByName ? ` by ${resolvedByName}` : ""}
              {resolutionNote ? `: ${resolutionNote}` : ""}
            </span>
          )}
          {forfeitedBalanceAmount !== null && (
            <span className="block text-foreground">
              Balance given up by the account holder: {formatRupees(forfeitedBalanceAmount)}
            </span>
          )}
          {reopenedAt && (
            <span className="block">
              Reopened by the account holder {formatDateTime(reopenedAt)}
            </span>
          )}
          {status === "PENDING" && (
            <span className="block text-foreground">Balance owed: {formatRupees(balanceOwed)}</span>
          )}
          {status === "PENDING" && hasOpenFinalPayout && (
            <span className="block">Final payout in the finance queue</span>
          )}
        </>
      }
      trailing={
        <>
          <Badge tone="neutral" showDot={false}>
            {toTitleCase(user.role)}
          </Badge>
          <StatusBadge
            label={`Account ${toTitleCase(user.accountStatus).toLowerCase()}`}
            tone="neutral"
          />
        </>
      }
      actions={
        status === "PENDING" &&
        canManage && (
          <>
            {balanceOwed > 0 && !hasOpenFinalPayout && (
              <Button
                size="sm"
                variant="outline"
                aria-label={`Pay out balance for ${user.name}`}
                onClick={() => onPayOutBalance(request)}
              >
                Pay out balance
              </Button>
            )}
            <Button
              size="sm"
              aria-label={`Complete closure for ${user.name}`}
              onClick={() => onResolve({ kind: "complete", request })}
            >
              Complete
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-label={`Cancel request from ${user.name}`}
              onClick={() => onResolve({ kind: "cancel", request })}
            >
              Cancel request
            </Button>
          </>
        )
      }
    />
  );
};

export const AccountClosuresPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMPLIANCE);
  const [status, setStatus] = useSearchFilter("status", STATUS_FILTER);
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [payoutRequest, setPayoutRequest] = useState<AdminAccountClosureRequestView | null>(null);

  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteCursorPage([...CLOSURES_KEY, status], (cursor) =>
      accountClosuresApi.list(status, cursor),
    );
  const requests = data?.pages.flatMap((page) => page.requests) ?? [];

  const complete = useApiMutation({
    successMessage: "Account closed.",
    invalidateKeys: [[...CLOSURES_KEY]],
    mutationFn: ({ requestId, note }: { requestId: string; note: string }) =>
      accountClosuresApi.complete(requestId, note),
    onSuccess: () => setResolution(null),
  });
  const cancel = useApiMutation({
    successMessage: "Closure request cancelled.",
    invalidateKeys: [[...CLOSURES_KEY]],
    mutationFn: ({ requestId, note }: { requestId: string; note: string }) =>
      accountClosuresApi.cancel(requestId, note || undefined),
    onSuccess: () => setResolution(null),
  });
  const finalPayout = useApiMutation({
    successMessage: "Final payout sent to the finance queue.",
    errorMessage: getFinalPayoutErrorMessage,
    invalidateKeys: [[...CLOSURES_KEY]],
    mutationFn: (requestId: string) => accountClosuresApi.createFinalPayout(requestId),
    onSettled: () => setPayoutRequest(null),
  });
  const mutationByAction = { complete, cancel };

  const switchResolution = (nextResolution: Resolution | null) => {
    complete.reset();
    cancel.reset();
    setResolution(nextResolution);
  };

  const switchPayoutRequest = (nextRequest: AdminAccountClosureRequestView | null) => {
    finalPayout.reset();
    setPayoutRequest(nextRequest);
  };

  const confirmResolution = ({ kind, request }: Resolution, note: string) => {
    const requestId = request.id;
    switch (kind) {
      case "complete":
        return complete.mutate({ requestId, note });
      case "cancel":
        return cancel.mutate({ requestId, note });
      default: {
        const unhandledAction: never = kind;
        throw new Error(`Unhandled closure action: ${String(unhandledAction)}`);
      }
    }
  };

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Account closures">
        People who asked for their account to be closed.
      </CompliancePageHeader>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={setStatus}
        />
      </RecordToolbar>

      <RecordList
        label="Closure requests"
        noun={{ singular: "closure request", plural: "closure requests" }}
        records={requests}
        renderRecord={(request) => (
          <ClosureRow
            request={request}
            canManage={canManage}
            onResolve={switchResolution}
            onPayOutBalance={switchPayoutRequest}
          />
        )}
        emptyMessage="No closure requests here."
        isLoading={isLoading}
        errorMessage={isError ? "Couldn't load closure requests." : null}
        onRetry={() => void refetch()}
        hasMore={Boolean(hasNextPage)}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />

      {payoutRequest && (
        <FinalPayoutModal
          request={payoutRequest}
          isPending={finalPayout.isPending}
          onConfirm={() => finalPayout.mutate(payoutRequest.id)}
          onCancel={() => switchPayoutRequest(null)}
        />
      )}

      {resolution && (
        <ClosureResolutionModal
          resolution={resolution}
          isPending={mutationByAction[resolution.kind].isPending}
          hasError={mutationByAction[resolution.kind].isError}
          error={mutationByAction[resolution.kind].error}
          onConfirm={(note) => confirmResolution(resolution, note)}
          onCancel={() => switchResolution(null)}
        />
      )}
    </div>
  );
};

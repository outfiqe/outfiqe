import { Badge, Button, Select, Skeleton } from "@outfiqe/design-system";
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
import { LoadError } from "../../components/LoadError";
import { LoadMoreButton } from "../../components/LoadMoreButton";
import { COMPLIANCE_QUERY_ROOT, LOADING_ROW_COUNT } from "../../constants/compliance.constants";
import { accountClosuresApi, CLOSURE_STATUS_VALUES } from "../api/accountClosuresApi";
import { canPayOutBalance } from "../utils/closureMoney.utils";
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
  const { balanceOwed, hasOpenFinalPayout } = request;
  const showsMoney = canPayOutBalance(request);
  const isPending = status === "PENDING";
  const canPayOut = showsMoney && balanceOwed > 0 && !hasOpenFinalPayout;
  const resolutionLabel = status === "REOPENED" ? STATUS_LABELS.COMPLETED : STATUS_LABELS[status];

  return (
    <li className="space-y-1.5 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-foreground">{user.name}</p>
        <Badge tone="neutral" showDot={false}>
          {toTitleCase(user.role)}
        </Badge>
        <Badge tone="neutral" showDot={false}>
          Account {toTitleCase(user.accountStatus).toLowerCase()}
        </Badge>
      </div>
      <p className="break-words text-muted-foreground">{user.email}</p>
      <p className="text-muted-foreground">
        {SOURCE_LABELS[source]} · {formatDateTime(requestedAt)} · Code {confirmationCode}
      </p>
      {reason && <p className="whitespace-pre-wrap text-foreground">Reason: {reason}</p>}
      {status !== "PENDING" && (
        <p className="text-muted-foreground">
          {resolutionLabel} {formatDateTime(resolvedAt)}
          {resolvedByName ? ` by ${resolvedByName}` : ""}
          {resolutionNote ? `: ${resolutionNote}` : ""}
        </p>
      )}
      {reopenedAt && (
        <p className="text-muted-foreground">
          Reopened by the account holder {formatDateTime(reopenedAt)}
        </p>
      )}
      {showsMoney && <p className="text-foreground">Balance owed: {formatRupees(balanceOwed)}</p>}
      {showsMoney && hasOpenFinalPayout && (
        <p className="text-muted-foreground">Final payout in the finance queue</p>
      )}
      {canManage && (canPayOut || isPending) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {canPayOut && (
            <Button
              size="sm"
              variant="outline"
              aria-label={`Pay out balance for ${user.name}`}
              onClick={() => onPayOutBalance(request)}
            >
              Pay out balance
            </Button>
          )}
          {isPending && (
            <>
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
          )}
        </div>
      )}
    </li>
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

      <Select
        aria-label="Filter by status"
        value={status}
        onChange={(event) => setStatus(STATUS_FILTER.parse(event.target.value))}
        className="w-44"
      >
        {CLOSURE_STATUS_VALUES.map((value) => (
          <option key={value} value={value}>
            {STATUS_LABELS[value]}
          </option>
        ))}
      </Select>

      {isLoading && (
        <div className="space-y-3" role="status" aria-label="Loading">
          {Array.from({ length: LOADING_ROW_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-28 w-full" />
          ))}
        </div>
      )}
      {isError && (
        <LoadError message="Couldn't load closure requests." onRetry={() => void refetch()} />
      )}
      {!isLoading && !isError && requests.length === 0 && (
        <p className="text-sm text-muted-foreground">No closure requests here.</p>
      )}

      <ul className="space-y-3">
        {requests.map((request) => (
          <ClosureRow
            key={request.id}
            request={request}
            canManage={canManage}
            onResolve={switchResolution}
            onPayOutBalance={switchPayoutRequest}
          />
        ))}
      </ul>

      <LoadMoreButton
        hasNextPage={Boolean(hasNextPage)}
        isFetchingNextPage={isFetchingNextPage}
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

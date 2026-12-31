import {
  COMMISSION_STATUS_DESCRIPTION,
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate, formatRupees } from "@outfiqe/utils";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { commissionsApi } from "../api/commissionsApi";
import type { CommissionSourceValue, CommissionStatusValue } from "../api/commissionsSchemas";
import { useInfiniteCommissions } from "../hooks/useInfiniteCommissions";

const TABS: CommissionStatusValue[] = ["PENDING", "APPROVED", "AVAILABLE", "PAID", "VOIDED"];
const COMMISSIONS_STATUS_FILTER = oneOfFilter<CommissionStatusValue>(TABS, "PENDING");

const STATUS_FILTER_OPTIONS = TABS.map((status) => ({
  value: status,
  label: COMMISSION_STATUS_DESCRIPTION[status].label,
}));
const COMMISSION_NOUN = { singular: "commission", plural: "commissions" };

const SOURCE_LABEL: Record<CommissionSourceValue, string> = {
  TAG_CLICK: "Tagged drop",
  INTERNAL_LINK: "Muse link",
  EXTERNAL_LINK: "Shared link",
  OUTFIT_BUILD: "Build",
};

export const CommissionsListSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManageCommissions = canUse(PLATFORM_MANAGE_PERMISSION.COMMISSIONS);
  const [tab, setTab] = useSearchFilter("status", COMMISSIONS_STATUS_FILTER);
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);

  const {
    data: commissionsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteCommissions(tab);
  const commissions = commissionsQuery?.pages.flatMap((page) => page.items) ?? [];

  const COMMISSIONS_QUERY_KEY = ["commissions"];

  const approve = useApiMutation({
    successMessage: "Commission approved.",
    mutationFn: (id: string) => commissionsApi.approve(id),
    invalidateKeys: [COMMISSIONS_QUERY_KEY],
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const voidCommission = useApiMutation({
    successMessage: "Commission voided.",
    mutationFn: ({ id, reason }: { id: string; reason: string }) => commissionsApi.void(id, reason),
    invalidateKeys: [COMMISSIONS_QUERY_KEY],
    onSuccess: () => setVoidTargetId(null),
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const markPaid = useApiMutation({
    successMessage: "Commission marked as paid.",
    mutationFn: (id: string) => commissionsApi.markPaid(id),
    invalidateKeys: [COMMISSIONS_QUERY_KEY],
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const isActing = approve.isPending || voidCommission.isPending || markPaid.isPending;

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">Commissions earned</h2>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Commissions"
        noun={COMMISSION_NOUN}
        records={commissions}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load commissions." : null}
        onRetry={() => void refetch()}
        emptyMessage={`No ${COMMISSION_STATUS_DESCRIPTION[tab].label.toLowerCase()} commissions.`}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={({
          id,
          recipientName,
          recipientKind,
          productName,
          brandName,
          source,
          status,
          amount,
          createdAt,
        }) => (
          <RecordRow
            title={recipientName}
            details={
              <>
                <span className="block">
                  {productName} · {brandName} · {SOURCE_LABEL[source]}
                </span>
                <span className="block">
                  {formatRupees(amount)} · {formatDate(createdAt)}
                </span>
              </>
            }
            trailing={
              <>
                <StatusBadge {...COMMISSION_STATUS_DESCRIPTION[status]} />
                {recipientKind === "BRAND" && <StatusBadge label="Brand" tone="neutral" />}
              </>
            }
            actions={
              canManageCommissions &&
              status !== "PAID" &&
              status !== "VOIDED" && (
                <>
                  {status === "PENDING" && (
                    <Button
                      size="sm"
                      onClick={() => approve.mutate(id)}
                      disabled={isActing}
                      isLoading={approve.isPending && approve.variables === id}
                    >
                      Approve
                    </Button>
                  )}
                  {status === "AVAILABLE" && (
                    <Button
                      size="sm"
                      onClick={() => markPaid.mutate(id)}
                      disabled={isActing}
                      isLoading={markPaid.isPending && markPaid.variables === id}
                    >
                      Mark paid
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVoidTargetId(id)}
                    disabled={isActing}
                  >
                    Void
                  </Button>
                </>
              )
            }
          />
        )}
      />

      <TextPromptModal
        open={voidTargetId !== null}
        title="Void commission"
        label="Reason for voiding this commission"
        confirmLabel="Void"
        pendingLabel="Voiding…"
        isPending={voidCommission.isPending}
        onConfirm={(reason) => {
          if (voidTargetId) voidCommission.mutate({ id: voidTargetId, reason });
        }}
        onCancel={() => setVoidTargetId(null)}
      />
    </div>
  );
};

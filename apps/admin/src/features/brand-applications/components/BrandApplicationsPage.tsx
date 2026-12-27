import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { ApiClientError } from "@/lib/apiClient";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { brandApplicationsApi } from "../api/brandApplicationsApi";
import type { BrandApplicationStatusValue } from "../api/brandApplicationsSchemas";
import { BRAND_APPLICATION_STATUS_DESCRIPTION } from "../constants/brandApplicationStatus.constants";
import { useInfiniteBrandApplications } from "../hooks/useInfiniteBrandApplications";

const TABS: BrandApplicationStatusValue[] = ["PENDING", "APPROVED", "REJECTED"];
const BRAND_APPLICATIONS_STATUS_FILTER = oneOfFilter<BrandApplicationStatusValue>(TABS, "PENDING");

const STATUS_FILTER_OPTIONS = TABS.map((status) => ({
  value: status,
  label: BRAND_APPLICATION_STATUS_DESCRIPTION[status].label,
}));
const APPLICATION_NOUN = { singular: "application", plural: "applications" };
const EMPTY_MESSAGE: Record<BrandApplicationStatusValue, string> = {
  PENDING: "No applications waiting for review.",
  APPROVED: "No approved applications yet.",
  REJECTED: "No rejected applications.",
};

const INVITE_NOT_DELIVERED_MESSAGE =
  "The invite email didn't send. Use Resend invite on the Approved tab.";

const reviewFailureMessage = (mutationError: unknown, fallback: string): string =>
  mutationError instanceof ApiClientError ? mutationError.message : fallback;

export const BrandApplicationsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canReviewBrands = canUse(PLATFORM_MANAGE_PERMISSION.BRANDS);
  const [tab, setTab] = useSearchFilter("status", BRAND_APPLICATIONS_STATUS_FILTER);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);

  const {
    data: applicationsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteBrandApplications(tab);
  const applications = applicationsQuery?.pages.flatMap((page) => page.applications) ?? [];

  const approve = useApiMutation({
    mutationFn: (id: string) => brandApplicationsApi.approve(id),
    invalidateKeys: [["brand-applications"]],
    onSuccess: ({ isInviteDelivered }) => {
      if (isInviteDelivered) toast.success("Application approved. Invite sent.");
      else toast.error(INVITE_NOT_DELIVERED_MESSAGE);
    },
  });

  const resendInvite = useApiMutation({
    mutationFn: (id: string) => brandApplicationsApi.resendInvite(id),
    invalidateKeys: [["brand-applications"]],
    onSuccess: ({ isInviteDelivered }) => {
      if (isInviteDelivered) toast.success("Invite resent.");
      else toast.error(INVITE_NOT_DELIVERED_MESSAGE);
    },
  });

  const reject = useApiMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      brandApplicationsApi.reject(id, reason),
    invalidateKeys: [["brand-applications"]],
    onSuccess: () => {
      setRejectTargetId(null);
      toast.success("Application rejected.");
    },
  });

  const actionErrorFor = (applicationId: string): string | null => {
    if (approve.isError && approve.variables === applicationId) {
      return reviewFailureMessage(approve.error, "Couldn't approve this application. Try again.");
    }
    if (resendInvite.isError && resendInvite.variables === applicationId) {
      return reviewFailureMessage(resendInvite.error, "Couldn't resend the invite. Try again.");
    }
    if (reject.isError && reject.variables?.id === applicationId) {
      return reviewFailureMessage(reject.error, "Couldn't reject this application. Try again.");
    }
    return null;
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Brand applications</h1>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Brand applications"
        noun={APPLICATION_NOUN}
        records={applications}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load applications." : null}
        onRetry={() => void refetch()}
        emptyMessage={EMPTY_MESSAGE[tab]}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={({
          id,
          brandName,
          status,
          contactName,
          makesOwnPieces,
          email,
          phone,
          instagram,
          isAwaitingBrandSetup,
        }) => {
          const summaryLine = [contactName, makesOwnPieces].filter(Boolean).join(" · ");
          const actionError = actionErrorFor(id);
          const canResendInvite = canReviewBrands && isAwaitingBrandSetup;
          const canDecide = canReviewBrands && status === "PENDING";

          return (
            <RecordRow
              title={brandName}
              details={
                <>
                  <span className="block">{summaryLine}</span>
                  <span className="block">
                    {email || "No email on file"} · {phone} · {instagram}
                  </span>
                </>
              }
              trailing={<StatusBadge {...BRAND_APPLICATION_STATUS_DESCRIPTION[status]} />}
              actions={
                (canResendInvite || canDecide) && (
                  <>
                    {canResendInvite && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => resendInvite.mutate(id)}
                        isLoading={resendInvite.isPending && resendInvite.variables === id}
                        disabled={resendInvite.isPending}
                      >
                        Resend invite
                      </Button>
                    )}
                    {canDecide && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => approve.mutate(id)}
                          isLoading={approve.isPending && approve.variables === id}
                          disabled={approve.isPending || reject.isPending}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRejectTargetId(id)}
                          disabled={approve.isPending || reject.isPending}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </>
                )
              }
              footer={actionError && <p className="text-destructive">{actionError}</p>}
            />
          );
        }}
      />

      <TextPromptModal
        open={rejectTargetId !== null}
        title="Reject brand application"
        label="Reason for rejecting (optional)"
        required={false}
        confirmLabel="Reject"
        pendingLabel="Rejecting…"
        isPending={reject.isPending}
        onConfirm={(reason) => {
          if (rejectTargetId) reject.mutate({ id: rejectTargetId, reason: reason || undefined });
        }}
        onCancel={() => setRejectTargetId(null)}
      />
    </div>
  );
};

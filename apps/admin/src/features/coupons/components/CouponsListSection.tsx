import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, ProgressBar, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatRupees } from "@outfiqe/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { couponsApi } from "../api/couponsApi";
import type { Coupon, CouponStatusValue } from "../api/couponsSchemas";
import { COUPON_STATUS_DESCRIPTION } from "../constants/couponStatus.constants";
import { useInfiniteCoupons } from "../hooks/useInfiniteCoupons";
import { CouponPerformanceModal } from "./CouponPerformanceModal";
import { CreateCouponModal } from "./CreateCouponModal";

const DEFAULT_COUPON_STATUS: CouponStatusValue = "ACTIVE";
const TABS: CouponStatusValue[] = [DEFAULT_COUPON_STATUS, "PAUSED", "ARCHIVED"];
const COUPON_STATUS_FILTER = oneOfFilter<CouponStatusValue>(TABS, DEFAULT_COUPON_STATUS);

const STATUS_FILTER_OPTIONS = TABS.map((status) => ({
  value: status,
  label: COUPON_STATUS_DESCRIPTION[status].label,
}));
const COUPON_NOUN = { singular: "coupon", plural: "coupons" };
const NEARLY_SPENT_PERCENT = 95;

const STATUS_CHANGE_MESSAGE: Record<CouponStatusValue, string> = {
  ACTIVE: "Coupon activated.",
  PAUSED: "Coupon paused.",
  ARCHIVED: "Coupon archived.",
};
const MAX_COUPON_BUDGET = 10_000_000;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

const validateBudgetText = (trimmedValue: string): string | null => {
  if (trimmedValue === "") return null;
  if (!WHOLE_NUMBER_PATTERN.test(trimmedValue))
    return "Use a whole number with no decimals or minus sign.";
  const budget = Number(trimmedValue);
  if (budget < 1) return "Use a number that is at least 1, or leave blank for no cap.";
  if (budget > MAX_COUPON_BUDGET)
    return `Use a number up to ${MAX_COUPON_BUDGET.toLocaleString()}.`;
  return null;
};

const describeAmount = (coupon: Coupon): string => {
  if (coupon.type === "PERCENT") {
    const percent = (coupon.percentBasisPoints ?? 0) / 100;
    return coupon.maxDiscountAmount
      ? `${percent}% off, up to ${formatRupees(coupon.maxDiscountAmount)}`
      : `${percent}% off`;
  }
  return `${formatRupees(coupon.fixedAmount ?? 0)} off`;
};

export const CouponsListSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManageCoupons = canUse(PLATFORM_MANAGE_PERMISSION.COUPONS);
  const [tab, setTab] = useSearchFilter("status", COUPON_STATUS_FILTER);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [performanceCoupon, setPerformanceCoupon] = useState<Coupon | null>(null);
  const [budgetEditCoupon, setBudgetEditCoupon] = useState<Coupon | null>(null);
  const queryClient = useQueryClient();

  const {
    data: couponsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteCoupons(tab);
  const coupons = couponsQuery?.pages.flatMap((page) => page.coupons) ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-coupons"] });

  const updateStatus = useApiMutation({
    mutationFn: ({ id, status }: { id: string; status: CouponStatusValue }) =>
      couponsApi.updateStatus(id, status),
    invalidateKeys: [["admin-coupons"]],
    successMessage: (_updated, { status }) => STATUS_CHANGE_MESSAGE[status],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const approve = useApiMutation({
    mutationFn: (id: string) => couponsApi.approve(id),
    invalidateKeys: [["admin-coupons"]],
    successMessage: "Coupon approved.",
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const updateBudget = useApiMutation({
    mutationFn: ({ id, totalBudgetAmount }: { id: string; totalBudgetAmount: number | null }) =>
      couponsApi.updateBudget(id, { totalBudgetAmount, maxRedemptions: null }),
    invalidateKeys: [["admin-coupons"]],
    successMessage: "Coupon budget updated.",
    onSuccess: () => setBudgetEditCoupon(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const isActing = updateStatus.isPending || approve.isPending || updateBudget.isPending;

  const submitBudgetEdit = (value: string) => {
    if (!budgetEditCoupon) return;
    const totalBudgetAmount = value === "" ? null : Number(value);
    updateBudget.mutate({ id: budgetEditCoupon.id, totalBudgetAmount });
  };

  return (
    <div>
      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={tab}
          onChange={setTab}
        />
        {canManageCoupons && (
          <Button size="sm" onClick={() => setIsCreateOpen(true)}>
            New coupon
          </Button>
        )}
      </RecordToolbar>

      <RecordList
        label="Coupons"
        noun={COUPON_NOUN}
        records={coupons}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load coupons." : null}
        onRetry={() => void refetch()}
        emptyMessage="No coupons here yet."
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={(coupon) => {
          const pendingApproval = coupon.requiresApproval && coupon.approvedById === null;

          return (
            <RecordRow
              title={coupon.code}
              details={
                <span className="block">
                  {describeAmount(coupon)} · {coupon.redemptionCount.toLocaleString()} redeemed
                  {coupon.maxRedemptions ? ` / ${coupon.maxRedemptions.toLocaleString()} max` : ""}
                </span>
              }
              trailing={
                <>
                  <StatusBadge {...COUPON_STATUS_DESCRIPTION[coupon.status]} />
                  {pendingApproval && <StatusBadge label="Pending approval" tone="negative" />}
                </>
              }
              actions={
                <>
                  {canManageCoupons && pendingApproval && (
                    <Button size="sm" onClick={() => approve.mutate(coupon.id)} disabled={isActing}>
                      Approve
                    </Button>
                  )}
                  {canManageCoupons && !pendingApproval && coupon.status !== "ARCHIVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateStatus.mutate({
                          id: coupon.id,
                          status: coupon.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                        })
                      }
                      disabled={isActing}
                    >
                      {coupon.status === "ACTIVE" ? "Pause" : "Activate"}
                    </Button>
                  )}
                  {canManageCoupons && coupon.status !== "ARCHIVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateStatus.mutate({ id: coupon.id, status: "ARCHIVED" })}
                      disabled={isActing}
                    >
                      Archive
                    </Button>
                  )}
                  {canManageCoupons && (
                    <Button size="sm" variant="outline" onClick={() => setBudgetEditCoupon(coupon)}>
                      Edit budget
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setPerformanceCoupon(coupon)}>
                    Performance
                  </Button>
                </>
              }
              footer={
                coupon.totalBudgetAmount !== null && (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {formatRupees(coupon.spentAmount)} of{" "}
                        {formatRupees(coupon.totalBudgetAmount)} spent
                      </span>
                      <span>{coupon.budgetUtilizationPercent ?? 0}%</span>
                    </div>
                    <ProgressBar
                      label={`${coupon.code} budget utilization`}
                      value={coupon.spentAmount}
                      max={coupon.totalBudgetAmount}
                      fillClassName={
                        (coupon.budgetUtilizationPercent ?? 0) >= NEARLY_SPENT_PERCENT
                          ? "bg-destructive"
                          : undefined
                      }
                    />
                  </div>
                )
              }
            />
          );
        }}
      />

      <CreateCouponModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={invalidate}
      />
      <CouponPerformanceModal
        coupon={performanceCoupon}
        onClose={() => setPerformanceCoupon(null)}
      />
      <TextPromptModal
        open={budgetEditCoupon !== null}
        title={`Edit budget — ${budgetEditCoupon?.code ?? ""}`}
        description="Leave blank for an uncapped budget."
        label="Total budget (Rs.)"
        inputType="number"
        required={false}
        validate={validateBudgetText}
        defaultValue={budgetEditCoupon?.totalBudgetAmount?.toString() ?? ""}
        confirmLabel="Save"
        pendingLabel="Saving…"
        isPending={updateBudget.isPending}
        onConfirm={submitBudgetEdit}
        onCancel={() => setBudgetEditCoupon(null)}
      />
    </div>
  );
};

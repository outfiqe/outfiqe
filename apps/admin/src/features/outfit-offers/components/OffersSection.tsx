import {
  OUTFIT_OFFER_STATUS_DESCRIPTION,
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

import { type AdminOfferAction, type OfferFilter, offersApi } from "../api/outfitOffersApi";
import type { AdminOffer } from "../api/outfitOffersSchemas";
import { ADMIN_OFFERS_QUERY_KEY, useInfiniteOffers } from "../hooks/useInfiniteOffers";

const NO_ACTIONS = 0;

type OfferTabKey = "AWAITING_RESPONSE" | "ACCEPTED" | "POSTED" | "RELEASED" | "NEEDS_MANUAL_REFUND";

type OfferTab = { value: OfferTabKey; label: string; filter: OfferFilter };

const WAITING_ON_CREATOR_TAB: OfferTab = {
  value: "AWAITING_RESPONSE",
  label: "Waiting on muse",
  filter: { kind: "status", status: "AWAITING_RESPONSE" },
};

const FILTER_TABS: OfferTab[] = [
  WAITING_ON_CREATOR_TAB,
  { value: "ACCEPTED", label: "Accepted", filter: { kind: "status", status: "ACCEPTED" } },
  { value: "POSTED", label: "Dropped", filter: { kind: "status", status: "POSTED" } },
  { value: "RELEASED", label: "Released", filter: { kind: "status", status: "RELEASED" } },
  {
    value: "NEEDS_MANUAL_REFUND",
    label: "Needs manual refund",
    filter: { kind: "refund", refundStatus: "NEEDS_MANUAL_REFUND" },
  },
];

const ACTION_COPY: Record<AdminOfferAction, { button: string; title: string; label: string }> = {
  release: {
    button: "Release to muse",
    title: "Release offer to the muse",
    label: "Why are you releasing this offer?",
  },
  refund: {
    button: "Refund brand",
    title: "Refund the brand",
    label: "Why are you refunding this offer?",
  },
  "mark-refunded": {
    button: "Mark refunded",
    title: "Record a manual refund",
    label: "How was the brand refunded? (reference)",
  },
};

const actionsFor = ({ status, refundStatus }: AdminOffer): AdminOfferAction[] => {
  if (refundStatus === "NEEDS_MANUAL_REFUND") return ["mark-refunded"];
  if (status === "ACCEPTED" || status === "POSTED") return ["release", "refund"];
  if (status === "AWAITING_RESPONSE") return ["refund"];
  return [];
};

export const OffersSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMMISSIONS);
  const [activeTab, setActiveTab] = useState<OfferTab>(WAITING_ON_CREATOR_TAB);
  const [pendingAction, setPendingAction] = useState<{
    offerId: string;
    action: AdminOfferAction;
  } | null>(null);
  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteOffers(activeTab.filter);
  const offers = data?.pages.flatMap((page) => page.items) ?? [];

  const act = useApiMutation({
    successMessage: "Offer updated.",
    mutationFn: ({
      offerId,
      action,
      reason,
    }: {
      offerId: string;
      action: AdminOfferAction;
      reason: string;
    }) => offersApi.act(offerId, action, reason),
    invalidateKeys: [[ADMIN_OFFERS_QUERY_KEY]],
    onSuccess: () => setPendingAction(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const pendingCopy = pendingAction ? ACTION_COPY[pendingAction.action] : null;

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">Build offers</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Money brands paid to muses for dropping a build. Release or refund by hand when there is a
        dispute; every action is audited.
      </p>

      <RecordToolbar>
        <RecordFilterChips
          label="Offer filter"
          options={FILTER_TABS}
          value={activeTab.value}
          onChange={(nextValue) =>
            setActiveTab(
              FILTER_TABS.find((tab) => tab.value === nextValue) ?? WAITING_ON_CREATOR_TAB,
            )
          }
        />
      </RecordToolbar>

      <RecordList
        label="Build offers"
        noun={{ singular: "offer", plural: "offers" }}
        records={offers}
        renderRecord={(offer) => {
          const { id, brand, creator, amount, paymentMethod, status, outfitTitle, createdAt } =
            offer;
          const availableActions = canManage ? actionsFor(offer) : [];
          return (
            <RecordRow
              title={`${brand.name} → ${creator.name}`}
              details={
                <>
                  <span className="block">
                    {outfitTitle ?? "Untitled build"} · {paymentMethod}
                  </span>
                  <span className="block">
                    {formatRupees(amount)} · {formatDate(createdAt)}
                  </span>
                </>
              }
              trailing={<StatusBadge {...OUTFIT_OFFER_STATUS_DESCRIPTION[status]} />}
              actions={
                availableActions.length > NO_ACTIONS &&
                availableActions.map((action) => (
                  <Button
                    key={action}
                    size="sm"
                    variant={action === "refund" ? "outline" : "default"}
                    disabled={act.isPending}
                    onClick={() => setPendingAction({ offerId: id, action })}
                  >
                    {ACTION_COPY[action].button}
                  </Button>
                ))
              }
            />
          );
        }}
        emptyMessage="No offers in this view."
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load offers." : null}
        onRetry={() => void refetch()}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />

      <TextPromptModal
        open={pendingAction !== null}
        title={pendingCopy?.title ?? ""}
        label={pendingCopy?.label ?? ""}
        confirmLabel={pendingCopy?.button ?? ""}
        pendingLabel="Saving…"
        isPending={act.isPending}
        onConfirm={(reason) => {
          if (pendingAction) act.mutate({ ...pendingAction, reason });
        }}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};

import { RecordList } from "@outfiqe/components";
import { Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { useCodSummary } from "../hooks/useCodSummary";
import { CodPartnerSummaryList } from "./CodPartnerSummaryList";
import { CodRemittancesSection } from "./CodRemittancesSection";
import { UnremittedParcelsSection } from "./UnremittedParcelsSection";

const PARTNER_NOUN = { singular: "partner", plural: "partners" };
const SKELETON_CARD_COUNT = 3;

export const CodPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { data: partners, isPending, isError, refetch } = useCodSummary();
  const [chosenPartnerId, setChosenPartnerId] = useState<string | null>(null);
  const selectedPartner =
    partners?.find(({ partnerId }) => partnerId === chosenPartnerId) ?? partners?.[0] ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Partner cash</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cash delivery partners collected on our parcels and haven&apos;t paid in yet. When a
          payment arrives, tick the parcels it covers, enter each partner fee and record it, so no
          parcel&apos;s cash is counted twice.
        </p>
      </div>

      <RecordList
        label="Partners holding cash"
        noun={PARTNER_NOUN}
        records={partners?.map((partner) => ({ ...partner, id: partner.partnerId })) ?? []}
        isLoading={isPending}
        loadingPlaceholder={
          <div
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            aria-busy="true"
            aria-label="Loading partner cash"
          >
            {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
              <Skeleton key={index} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        }
        errorMessage={isError ? "We couldn't load partner cash." : null}
        onRetry={() => void refetch()}
        emptyMessage="No partner is holding cash for us right now."
        renderRecords={(cashHoldingPartners) =>
          selectedPartner && (
            <CodPartnerSummaryList
              partners={cashHoldingPartners}
              selectedPartnerId={selectedPartner.partnerId}
              onSelectPartner={setChosenPartnerId}
            />
          )
        }
      />
      {selectedPartner && (
        <>
          <UnremittedParcelsSection
            key={selectedPartner.partnerId}
            partner={selectedPartner}
            canManage={canManage}
          />
          <CodRemittancesSection partnerId={selectedPartner.partnerId} />
        </>
      )}
    </div>
  );
};

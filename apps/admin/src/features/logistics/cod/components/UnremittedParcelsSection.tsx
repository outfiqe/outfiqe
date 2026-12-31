import { RecordList } from "@outfiqe/components";
import { Button, FilterChip } from "@outfiqe/design-system";
import { formatRupees } from "@outfiqe/utils";
import { useState } from "react";

import type { CodPartnerSummary, UnremittedParcel } from "../api/codSchemas";
import { useInfiniteUnremittedParcels } from "../hooks/useInfiniteUnremittedParcels";
import {
  defaultPartnerFee,
  type PartnerFeeByShipmentId,
  sumRemittanceTotals,
} from "../utils/codRemittance.utils";
import { RecordRemittanceModal } from "./RecordRemittanceModal";
import { UnremittedParcelsTable } from "./UnremittedParcelsTable";

const NO_TICKED_PARCELS = 0;
const PARCEL_NOUN = { singular: "parcel", plural: "parcels" };

type UnremittedParcelsSectionProps = { partner: CodPartnerSummary; canManage: boolean };

export const UnremittedParcelsSection = ({ partner, canManage }: UnremittedParcelsSectionProps) => {
  const [isOnlyOverdue, setIsOnlyOverdue] = useState(false);
  const [feeByShipmentId, setFeeByShipmentId] = useState<PartnerFeeByShipmentId>({});
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const parcelsQuery = useInfiniteUnremittedParcels(partner.partnerId, isOnlyOverdue);
  const parcels = parcelsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = sumRemittanceTotals(parcels, feeByShipmentId);
  const hasTickedParcels = totals.parcelCount > NO_TICKED_PARCELS;

  const toggleParcel = (parcel: UnremittedParcel) =>
    setFeeByShipmentId((currentFees) => {
      const { [parcel.shipmentId]: removedFee, ...otherFees } = currentFees;
      return removedFee === undefined
        ? { ...currentFees, [parcel.shipmentId]: defaultPartnerFee(parcel) }
        : otherFees;
    });

  const changePartnerFee = (shipmentId: string, partnerFee: number) =>
    setFeeByShipmentId((currentFees) => ({ ...currentFees, [shipmentId]: partnerFee }));

  const switchOverdueFilter = (shouldShowOnlyOverdue: boolean) => {
    setIsOnlyOverdue(shouldShowOnlyOverdue);
    setFeeByShipmentId({});
  };

  const finishRecording = () => {
    setFeeByShipmentId({});
    setIsRecordModalOpen(false);
  };

  return (
    <section className="space-y-3" aria-labelledby="unremitted-parcels-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="unremitted-parcels-heading" className="text-lg font-semibold text-foreground">
          Cash {partner.partnerName} still holds
        </h2>
        <FilterChip isSelected={isOnlyOverdue} onClick={() => switchOverdueFilter(!isOnlyOverdue)}>
          Only overdue parcels
        </FilterChip>
      </div>

      <RecordList
        label="Cash parcels not paid in"
        noun={PARCEL_NOUN}
        records={parcels.map((parcel) => ({ ...parcel, id: parcel.shipmentId }))}
        isLoading={parcelsQuery.isPending}
        errorMessage={parcelsQuery.isError ? "We couldn't load these parcels." : null}
        onRetry={() => void parcelsQuery.refetch()}
        emptyMessage="Every delivered cash parcel from this partner has been paid in."
        hasMore={parcelsQuery.hasNextPage}
        isLoadingMore={parcelsQuery.isFetchingNextPage}
        onLoadMore={() => void parcelsQuery.fetchNextPage()}
        renderRecords={(unpaidParcels) => (
          <UnremittedParcelsTable
            parcels={unpaidParcels}
            canTick={canManage}
            feeByShipmentId={feeByShipmentId}
            onToggleParcel={toggleParcel}
            onChangeFee={changePartnerFee}
          />
        )}
      />

      {canManage && hasTickedParcels && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <p className="text-sm text-foreground">
            {totals.parcelCount} parcels ticked · {formatRupees(totals.receivedAmount)} expected
            after {formatRupees(totals.partnerFeeAmount)} in fees
          </p>
          <Button onClick={() => setIsRecordModalOpen(true)}>Record payment</Button>
        </div>
      )}

      {isRecordModalOpen && (
        <RecordRemittanceModal
          partnerId={partner.partnerId}
          partnerName={partner.partnerName}
          lines={Object.entries(feeByShipmentId).map(([shipmentId, partnerFeeAmount]) => ({
            shipmentId,
            partnerFeeAmount,
          }))}
          totals={totals}
          onRecorded={finishRecording}
          onClose={() => setIsRecordModalOpen(false)}
        />
      )}
    </section>
  );
};

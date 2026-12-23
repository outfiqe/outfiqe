import { Badge, Button } from "@outfiqe/design-system";

import { formatRupees } from "@/features/crm/utils/format.utils";

import type { BrandOutfitOffer } from "../api/brandOutfitOffersSchemas";
import { OFFER_STATUS_LABEL, OFFER_STATUS_TONE } from "../constants/brandOutfitOffers.constants";
import {
  canCancelOffer,
  describeOfferDeadline,
  describeOfferRefund,
  isAwaitingPayment,
} from "../utils/brandOutfitOffers.utils";

const UNTITLED_BUILD = "Untitled build";

type BrandOutfitOfferCardProps = {
  offer: BrandOutfitOffer;
  isCancelling: boolean;
  onCancel: (offerId: string) => void;
};

export const BrandOutfitOfferCard = ({
  offer,
  isCancelling,
  onCancel,
}: BrandOutfitOfferCardProps) => {
  const { id, creator, amount, note, status, outfitTitle } = offer;
  const deadlineLine = describeOfferDeadline(offer);
  const refundLine = describeOfferRefund(offer);

  return (
    <li className="space-y-2 break-words rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">To {creator.name}</h2>
          <p className="font-display text-lg font-bold text-foreground">{formatRupees(amount)}</p>
        </div>
        <Badge tone={OFFER_STATUS_TONE[status]} showDot={false}>
          {OFFER_STATUS_LABEL[status]}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">{outfitTitle ?? UNTITLED_BUILD}</p>
      {note && <p className="text-sm text-muted-foreground">“{note}”</p>}
      {deadlineLine && <p className="text-xs text-muted-foreground">{deadlineLine}</p>}
      {refundLine && <p className="text-xs text-muted-foreground">{refundLine}</p>}
      {isAwaitingPayment(offer) && (
        <p className="text-xs text-muted-foreground">
          The brand owner finishes this payment on Outfiqe.
        </p>
      )}
      {canCancelOffer(offer) && (
        <Button size="sm" variant="outline" isLoading={isCancelling} onClick={() => onCancel(id)}>
          Cancel offer
        </Button>
      )}
    </li>
  );
};

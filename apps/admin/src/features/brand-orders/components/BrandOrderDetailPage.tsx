import { describeShipmentStatus, PAYMENT_STATUS_DESCRIPTION } from "@outfiqe/components";
import { Badge, Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { formatDate, formatOrderReference } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { Shirt } from "lucide-react";
import { useState } from "react";

import { BackLink } from "@/components/BackLink";
import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  type BrandShipmentDetail,
  type BrandShipmentItem,
  FULFILMENT_MODE,
  PICKUP_STATUS,
} from "../api/brandOrdersSchemas";
import { useBrandShipment } from "../hooks/useBrandShipment";
import { useShipmentActions } from "../hooks/useShipmentActions";
import {
  canRequestCancellation,
  nextShipmentStatus,
  ORDER_SUMMARY_LABEL,
  unitsStillToSend,
} from "../utils/shipmentStatus.utils";
import { MarkShippedModal } from "./MarkShippedModal";
import { PickupHandoverCard } from "./PickupHandoverCard";
import { ReportUnavailableModal } from "./ReportUnavailableModal";
import { RequestCancellationModal } from "./RequestCancellationModal";
import { UnavailableReportsList } from "./UnavailableReportsList";

const NONE_REFUNDED = 0;
const NO_UNITS_LEFT = 0;

const NEXT_ACTION_LABEL = {
  PACKED: "Mark packed",
  SHIPPED: "Mark shipped",
  DELIVERED: "Mark delivered",
} as const;

const DetailSkeleton = () => (
  <div role="status" aria-label="Loading order" className="space-y-4">
    <Skeleton className="h-8 w-48 rounded-lg" />
    <Skeleton className="h-24 w-full rounded-2xl" />
    <Skeleton className="h-40 w-full rounded-2xl" />
  </div>
);

const describeUnitsToSend = (item: BrandShipmentItem): string => {
  const { sizeLabel, qty, refundedQty } = item;
  const unitsToSend = unitsStillToSend(item);
  if (refundedQty === NONE_REFUNDED) return `${sizeLabel} · Qty ${qty}`;
  if (unitsToSend === NO_UNITS_LEFT) return `${sizeLabel} · Qty ${qty} · Cancelled, don't send it`;
  return `${sizeLabel} · Send ${unitsToSend} of ${qty} · ${refundedQty} cancelled`;
};

const ITEM_IMAGE_SIZES = "56px";

const ItemIdentity = ({ item }: { item: BrandShipmentItem }) => {
  const { productName, imageUrl } = item;
  const { ImageComponent } = brandPlatformComponents;

  return (
    <>
      <span className="relative flex aspect-3/4 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
        {imageUrl ? (
          <ImageComponent src={imageUrl} alt="" sizes={ITEM_IMAGE_SIZES} />
        ) : (
          <Shirt className="size-6 text-foreground/25" strokeWidth={1} aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{productName}</span>
        <span className="block text-xs text-muted-foreground">{describeUnitsToSend(item)}</span>
      </span>
    </>
  );
};

const ItemsCard = ({
  items,
  canViewProducts,
}: {
  items: BrandShipmentItem[];
  canViewProducts: boolean;
}) => (
  <section className="rounded-2xl border border-border p-4">
    <h2 className="text-sm font-semibold text-foreground">Items in this shipment</h2>
    <ul className="mt-3 space-y-3">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3">
          {canViewProducts && item.productId ? (
            <Link
              to="/brand/products/$productId"
              params={{ productId: item.productId }}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ItemIdentity item={item} />
            </Link>
          ) : (
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <ItemIdentity item={item} />
            </span>
          )}
          <div className="shrink-0 text-right text-sm">
            <p className="font-medium text-foreground">{formatRupees(item.unitPrice)}</p>
            {item.unitPrice < item.listUnitPrice && (
              <p className="text-xs text-muted-foreground line-through">
                {formatRupees(item.listUnitPrice)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

const ShipToCard = ({ shipTo }: { shipTo: NonNullable<BrandShipmentDetail["shipTo"]> }) => (
  <section className="break-words rounded-2xl border border-border p-4">
    <h2 className="text-sm font-semibold text-foreground">Ship to</h2>
    <p className="mt-2 text-sm text-foreground">{shipTo.fullName}</p>
    <p className="text-sm text-muted-foreground">{shipTo.phone}</p>
    <p className="mt-1 text-sm text-muted-foreground">
      {shipTo.address}, {shipTo.city}
      {shipTo.landmark ? ` (${shipTo.landmark})` : ""}
    </p>
  </section>
);

const PayoutCard = ({ payout }: { payout: BrandShipmentDetail["payout"] }) => (
  <section className="rounded-2xl border border-border p-4">
    <h2 className="text-sm font-semibold text-foreground">Payout for this shipment</h2>
    <dl className="mt-3 space-y-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Gross</dt>
        <dd className="text-foreground">{formatRupees(payout.grossAmount)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Platform fee</dt>
        <dd className="text-foreground">− {formatRupees(payout.platformFee)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Payment fee</dt>
        <dd className="text-foreground">− {formatRupees(payout.gatewayFee)}</dd>
      </div>
      <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
        <dt className="text-foreground">Net</dt>
        <dd className="text-foreground">{formatRupees(payout.netAmount)}</dd>
      </div>
    </dl>
  </section>
);

const BrandOrderDetailContent = ({ groupId }: { groupId: string }) => {
  const { data: shipment, isLoading, error } = useBrandShipment(groupId);
  const { can, getBlockedReason } = useBrandWorkspaceAccess();
  const {
    advance,
    markReadyForPickup,
    reportUnavailable,
    requestCancellation,
    actionErrorMessage,
  } = useShipmentActions(groupId);
  const [isShippedModalOpen, setIsShippedModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  const closeShippedModal = () => setIsShippedModalOpen(false);
  const [isCancellationModalOpen, setIsCancellationModalOpen] = useState(false);
  const closeReportModal = () => setIsReportModalOpen(false);
  const closeCancellationModal = () => setIsCancellationModalOpen(false);

  const renderActions = (currentShipment: BrandShipmentDetail) => {
    const { status, fulfilmentMode, pickupStatus, cancellationRequestedAt } = currentShipment;
    if (cancellationRequestedAt) {
      return (
        <FormBanner>
          Cancellation requested
          {currentShipment.cancellationReason ? `: ${currentShipment.cancellationReason}` : ""}. Our
          team is reviewing it.
        </FormBanner>
      );
    }
    const blockedReason = getBlockedReason(BRAND_PERMISSION.ORDERS_HANDLE);
    const nextStatus = nextShipmentStatus(status);
    const isOutfiqeCollecting = fulfilmentMode === FULFILMENT_MODE.OUTFIQE_LOGISTICS;
    const canMarkReady = isOutfiqeCollecting && pickupStatus === PICKUP_STATUS.AWAITING_BRAND;
    const canAdvance = !isOutfiqeCollecting && nextStatus !== null;

    return (
      <div className="flex flex-wrap items-center gap-2">
        {canMarkReady && (
          <Button
            disabledReason={blockedReason}
            isLoading={markReadyForPickup.isPending}
            onClick={() => markReadyForPickup.mutate()}
          >
            Mark ready for pickup
          </Button>
        )}
        {canAdvance && nextStatus === "SHIPPED" && (
          <Button disabledReason={blockedReason} onClick={() => setIsShippedModalOpen(true)}>
            {NEXT_ACTION_LABEL.SHIPPED}
          </Button>
        )}
        {canAdvance && nextStatus !== null && nextStatus !== "SHIPPED" && (
          <Button
            disabledReason={blockedReason}
            isLoading={advance.isPending}
            onClick={() => advance.mutate({ status: nextStatus })}
          >
            {NEXT_ACTION_LABEL[nextStatus]}
          </Button>
        )}
        {currentShipment.canReportUnavailable && (
          <Button
            variant="outline"
            disabledReason={blockedReason}
            onClick={() => setIsReportModalOpen(true)}
          >
            Can&apos;t supply an item
          </Button>
        )}
        {canRequestCancellation(status) && (
          <Button
            variant="outline"
            disabledReason={blockedReason}
            onClick={() => setIsCancellationModalOpen(true)}
          >
            Request cancellation
          </Button>
        )}
      </div>
    );
  };

  return (
    <div>
      <BackLink to="/brand/orders">All orders</BackLink>

      {isLoading && <DetailSkeleton />}
      {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}

      {shipment && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">
                Order {formatOrderReference(shipment.orderId)}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Placed {formatDate(shipment.orderCreatedAt)} ·{" "}
                {PAYMENT_STATUS_DESCRIPTION[shipment.orderPaymentStatus].label} ·{" "}
                {ORDER_SUMMARY_LABEL[shipment.orderFulfilmentSummary]}
              </p>
            </div>
            <Badge tone={describeShipmentStatus(shipment).tone} showDot={false}>
              {describeShipmentStatus(shipment).label}
            </Badge>
          </div>

          {actionErrorMessage && <FormBanner>{actionErrorMessage}</FormBanner>}
          {shipment.trackingNumber && (
            <p className="break-words text-sm text-muted-foreground">
              {shipment.carrier} · {shipment.trackingNumber}
            </p>
          )}
          {renderActions(shipment)}
          {shipment.fulfilmentMode === FULFILMENT_MODE.OUTFIQE_LOGISTICS && (
            <PickupHandoverCard
              fulfilmentGroupId={groupId}
              pickupStatus={shipment.pickupStatus}
              pickupCode={shipment.pickupCode}
            />
          )}

          {shipment.shipTo && <ShipToCard shipTo={shipment.shipTo} />}
          <ItemsCard items={shipment.items} canViewProducts={can(BRAND_PERMISSION.PRODUCTS_VIEW)} />
          <UnavailableReportsList groupId={groupId} />
          {can(BRAND_PERMISSION.EARNINGS_VIEW) && <PayoutCard payout={shipment.payout} />}

          {isShippedModalOpen && (
            <MarkShippedModal
              isPending={advance.isPending}
              onClose={closeShippedModal}
              onSubmit={(shippingDetails) =>
                advance.mutate(
                  { status: "SHIPPED", ...shippingDetails },
                  { onSettled: closeShippedModal },
                )
              }
            />
          )}
          {isCancellationModalOpen && (
            <RequestCancellationModal
              isPending={requestCancellation.isPending}
              onClose={closeCancellationModal}
              onSubmit={(reason) =>
                requestCancellation.mutate(reason, { onSettled: closeCancellationModal })
              }
            />
          )}
          {isReportModalOpen && (
            <ReportUnavailableModal
              items={shipment.items}
              isPending={reportUnavailable.isPending}
              onClose={closeReportModal}
              onSubmit={(report) =>
                reportUnavailable.mutate(report, { onSettled: closeReportModal })
              }
            />
          )}
        </div>
      )}
    </div>
  );
};

export const BrandOrderDetailPage = ({ groupId }: { groupId: string }) => (
  <BrandPermissionGate permission={BRAND_PERMISSION.ORDERS_VIEW}>
    <BrandOrderDetailContent groupId={groupId} />
  </BrandPermissionGate>
);

"use client";

import { Button, Skeleton } from "@outfiqe/design-system";
import { formatOrderReference } from "@outfiqe/utils";
import { Ban, Clock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PRIVATE_ANALYTICS_CLASS_NAME } from "@/features/analytics/constants/analytics.constants";
import { useAuth } from "@/features/auth/context/AuthContext";
import { cn } from "@/shared/lib/cn";

import {
  BRAND_SHIPS_MODE,
  FulfilmentStatus,
  NO_REFUND_SUMMARY,
  PaymentMethod,
  PaymentStatus,
} from "../api/orderSchemas";
import { useOrder } from "../hooks/useOrder";
import { useRefundDestination } from "../hooks/useRefundDestination";
import {
  hasNoMoneyTaken,
  hasNothingLeftToPay,
  NOTHING_TO_PAY_LABEL,
} from "../utils/cancellationWording.utils";
import {
  buildCancelledMoneyLines,
  buildOrderCancellationNotice,
} from "../utils/orderRefundNotice.utils";
import { CancelItemsModal } from "./CancelItemsModal";
import { CancelOrderButton } from "./CancelOrderButton";
import { OrderCancellationNotice } from "./OrderCancellationNotice";
import { OrderPriceBreakdown } from "./OrderPriceBreakdown";
import { OrderRefundsSection } from "./OrderRefundsSection";
import { OrderTracker } from "./OrderTracker";
import { OrderTrackingTimeline } from "./OrderTrackingTimeline";
import { PendingPaymentPanel } from "./PendingPaymentPanel";
import { RefundDetailsActionBanner } from "./RefundDetailsActionBanner";
import { RefundDetailsCard } from "./RefundDetailsCard";
import { ShipmentTrackers } from "./ShipmentTrackers";
import { ShipmentTrackingLine } from "./ShipmentTrackingLine";
import { StatusBadge } from "./StatusBadge";
import { TransactionLedger } from "./TransactionLedger";

const NOTHING_REFUNDED = 0;
const NO_SHIPMENTS = 0;
const NO_CANCELLED_UNITS = 0;
const SINGLE_SHIPMENT = 1;
const NOTHING_LEFT_TO_PAY = 0;

type OrderDetailBodyProps = {
  orderId: string;
};

export const OrderDetailBody = ({ orderId }: OrderDetailBodyProps) => {
  const { isAuthenticated, isAuthResolved } = useAuth();
  const orderQuery = useOrder(orderId);
  const refundSummary = orderQuery.data?.refundSummary ?? NO_REFUND_SUMMARY;
  const hasRefunds =
    (orderQuery.data?.refundedAmount ?? NOTHING_REFUNDED) > NOTHING_REFUNDED ||
    refundSummary.cancelledUnitCount > NO_CANCELLED_UNITS;
  const refundDestinationQuery = useRefundDestination(orderId, hasRefunds);
  const [isCancelItemsOpen, setIsCancelItemsOpen] = useState(false);

  if (!isAuthResolved || orderQuery.isLoading) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="py-14 text-center">
        <p className="text-sm text-muted-foreground">Sign in to see this order.</p>
        <Button asChild className="mt-5">
          <Link href={`/login?redirect=/orders/${orderId}`}>Sign in</Link>
        </Button>
      </div>
    );
  }

  const order = orderQuery.data;
  if (!order) {
    return (
      <div className="py-14 text-center">
        <p className="text-sm text-muted-foreground">We couldn&apos;t find that order.</p>
        <Button asChild className="mt-5">
          <Link href="/orders">Back to your orders</Link>
        </Button>
      </div>
    );
  }

  const {
    id,
    subtotal,
    platformDiscountTotal,
    deliveryFee,
    codFee,
    total,
    paymentMethod,
    paymentStatus,
    fulfilmentStatus,
    canCancel,
    address,
    city,
    items,
    shipments,
    transactions,
    trackingStage,
    promisedDelivery,
  } = order;
  const hasMultipleShipments = shipments.length > 1;
  const brandShippedShipments = shipments.filter(
    ({ fulfilmentMode }) => fulfilmentMode === BRAND_SHIPS_MODE,
  );
  const cancellableItems = items.filter((orderItem) => orderItem.canCancel);
  const [onlyShipment] = shipments;
  const brandShippedSingleShipment =
    shipments.length === SINGLE_SHIPMENT && onlyShipment?.fulfilmentMode === BRAND_SHIPS_MODE
      ? onlyShipment
      : null;
  const refundDestination = refundDestinationQuery.data;
  const showsRefundDetails =
    refundDestination !== undefined &&
    (refundDestination.canEdit || refundDestination.destination !== null);
  const needsRefundDetails =
    refundDestination !== undefined &&
    refundDestination.canEdit &&
    refundDestination.destination === null;

  const orderCancelled = fulfilmentStatus === FulfilmentStatus.CANCELLED;
  const isMoneyUntaken = hasNoMoneyTaken(paymentStatus);
  const cancelledMoney = buildCancelledMoneyLines({
    total,
    fulfilmentStatus,
    paymentStatus,
    refundSummary,
  });
  const amountLeftToPay = cancelledMoney?.payAmount ?? total;
  const hasNothingToPay =
    hasNothingLeftToPay(fulfilmentStatus, paymentStatus) ||
    (isMoneyUntaken && amountLeftToPay === NOTHING_LEFT_TO_PAY);
  const awaitingPayment =
    !orderCancelled &&
    paymentMethod !== PaymentMethod.COD &&
    paymentStatus === PaymentStatus.INITIATED;
  const cancellationNotice = buildOrderCancellationNotice({
    fulfilmentStatus,
    paymentMethod,
    refundSummary,
  });
  const showsTracker = !awaitingPayment && !(orderCancelled && cancellationNotice !== null);

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="text-center">
        <div
          className={cn(
            "mx-auto flex size-16 items-center justify-center rounded-full",
            awaitingPayment || orderCancelled ? "bg-muted" : "bg-primary",
          )}
        >
          {awaitingPayment ? (
            <Clock className="size-7 text-muted-foreground" strokeWidth={2} />
          ) : orderCancelled ? (
            <Ban className="size-7 text-muted-foreground" strokeWidth={2} />
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="size-7 stroke-primary-foreground"
              fill="none"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
        <h1 className="mt-5 font-display text-2xl font-extrabold uppercase tracking-tight text-foreground">
          Order {formatOrderReference(id)}
        </h1>
        {!orderCancelled && !hasNothingToPay && (
          <p className="mt-4 text-sm text-muted-foreground">
            {awaitingPayment
              ? `Rs. ${total.toLocaleString()} via ${paymentMethod} — payment still pending.`
              : isMoneyUntaken
                ? `Keep Rs. ${amountLeftToPay.toLocaleString()} ready for the rider — you pay when it arrives.`
                : `Payment of Rs. ${total.toLocaleString()} via ${paymentMethod}.`}
          </p>
        )}
      </div>

      {cancellationNotice && <OrderCancellationNotice notice={cancellationNotice} />}
      {needsRefundDetails && (
        <RefundDetailsActionBanner
          amountAwaitingDetails={refundDestination.amountAwaitingDetails}
        />
      )}

      {awaitingPayment && (
        <div className="mt-6">
          <PendingPaymentPanel orderId={id} total={total} paymentMethod={paymentMethod} />
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-border p-5">
        {showsTracker &&
          (trackingStage ? (
            <div className="space-y-5">
              <OrderTrackingTimeline
                orderId={id}
                trackingStage={trackingStage}
                promisedDelivery={promisedDelivery}
              />
              {brandShippedShipments.length > NO_SHIPMENTS && (
                <ShipmentTrackers shipments={brandShippedShipments} />
              )}
            </div>
          ) : hasMultipleShipments ? (
            <ShipmentTrackers shipments={shipments} />
          ) : (
            <>
              <OrderTracker fulfilmentStatus={fulfilmentStatus} />
              {brandShippedSingleShipment && (
                <ShipmentTrackingLine shipment={brandShippedSingleShipment} />
              )}
            </>
          ))}

        <div
          className={cn(
            "flex justify-between text-sm text-muted-foreground",
            showsTracker && "mt-5 border-t border-border pt-4",
          )}
        >
          <span>Payment</span>
          {hasNothingToPay ? (
            <span>{NOTHING_TO_PAY_LABEL}</span>
          ) : (
            <StatusBadge status={paymentStatus} />
          )}
        </div>
        {!orderCancelled && (
          <div className="flex justify-between py-1.5 text-sm text-muted-foreground">
            <span>Delivering to</span>
            <span className={cn(PRIVATE_ANALYTICS_CLASS_NAME, "text-right")}>
              {address}, {city}
            </span>
          </div>
        )}
        <OrderPriceBreakdown
          items={items}
          subtotal={subtotal}
          couponDiscount={platformDiscountTotal}
          deliveryFee={deliveryFee}
          codFee={codFee}
          total={total}
          isMoneyUntaken={isMoneyUntaken}
          cancelledMoney={cancelledMoney}
        />

        {!isMoneyUntaken && <TransactionLedger transactions={transactions} />}
      </div>

      {cancellableItems.length > NOTHING_REFUNDED && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => setIsCancelItemsOpen(true)}>
            Cancel items
          </Button>
        </div>
      )}

      {canCancel && !awaitingPayment && (
        <div className="mt-4 flex justify-center">
          <CancelOrderButton orderId={id} isMoneyUntaken={isMoneyUntaken} />
        </div>
      )}

      {showsRefundDetails && (
        <RefundDetailsCard orderId={id} refundDestination={refundDestination} />
      )}
      {hasRefunds && <OrderRefundsSection orderId={id} />}

      {isCancelItemsOpen && (
        <CancelItemsModal
          orderId={id}
          cancellableItems={cancellableItems}
          onClose={() => setIsCancelItemsOpen(false)}
        />
      )}

      {!awaitingPayment && (
        <p className="mt-6 text-center text-sm">
          <Link
            href={`/print/receipt/${id}`}
            className="font-medium text-foreground underline underline-offset-2"
          >
            View receipt
          </Link>
        </p>
      )}

      <div className="mt-6 flex justify-center gap-2.5">
        <Button asChild variant="outline">
          <Link href="/orders">All orders</Link>
        </Button>
        <Button asChild>
          <Link href="/">Keep shopping</Link>
        </Button>
      </div>
    </div>
  );
};

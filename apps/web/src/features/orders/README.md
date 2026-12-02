# Orders (web)

## Purpose

The buyer's view of their own orders — the list at `/orders` and the single-order page at
`/orders/[id]`, including resuming or cancelling an unpaid wallet order, cancelling a whole order
that hasn't shipped yet (COD included), cancelling single items while the brand still has them,
seeing each refund, and telling us where to send a refund that can't go back automatically.

## Structure

- `components/OrdersListBody.tsx` — the `/orders` page body: auth gate (plus a `<NotAShopperNotice>`
  bounce for `BRAND_OWNER`/`ADMIN` — buyer order history is `CUSTOMER`-only, matching the
  `GET /orders` server gate), loading/empty states, and an infinite list of `OrderRow`s. When the
  first page fails it shows `LoadErrorNotice` ("We couldn't load your orders" + Try again), never
  the empty state, so a buyer is not told they have no orders; a later page failing keeps the
  orders already shown.
- `components/OrderRow.tsx` — one summary row in that list. When items were cancelled it adds a line from `describeOrderRowRefund` ("2 items cancelled · Rs. X refund on its way", "... · Action needed: add refund details" highlighted, "... · Rs. X off what you pay on delivery"), read from the summary's `refundSummary`.
- `components/OrderDetailBody.tsx` — the `/orders/[id]` page body. Picks the header treatment from
  payment state and composes `OrderTrackingTimeline` (an order with `trackingStage`, delivered
  through the Outfiqe hub, plus `ShipmentTrackers` for any brand-shipped groups in it), otherwise
  `OrderTracker` (or `ShipmentTrackers` for a multi-brand order), then `OrderPriceBreakdown`,
  `PendingPaymentPanel` / `TransactionLedger`.
- `components/OrderPriceBreakdown.tsx` — the receipt inside the order card: each line with its
  price (`unitPrice × qty`, brand discounts already included), then Subtotal, Coupon discount
  (`platformDiscountTotal`, only when used), Delivery ("Free" at 0), COD handling (only when
  charged) and Total. It mirrors the API's checkout pricing:
  `total = subtotal − platformDiscountTotal + deliveryFee + codFee`.
- `components/OrderTrackingTimeline.tsx` — the hub-delivered order's tracking: `TrackingStageSummary`
  (the current stage, a progress bar along the forward stages, "collected from 1 of 2 brands"
  and the delivery promise), a `TrackedParcelCard` per parcel (our parcel code, the partner's
  tracking link, "I didn't receive this" → `ReportNotReceivedModal`), and `TrackingEventList`
  (what happened, newest first, in Nepal time). Its text comes from the `orders.tracking.*`
  messages in `@/i18n/messages`.
- `components/OrderTracker.tsx` — the PLACED→PACKED→SHIPPED→DELIVERED stepper (or a "cancelled"
  line).
- `components/OrderCancellationNotice.tsx` — the status block at the top of the order page for a cancelled or partly cancelled order: what happened, why, and what happens to the money. With one refund cause, the reason is its `CANCELLATION_REASON_SENTENCES` sentence. With several, each cause gets a `MIXED_CAUSE_CLAUSES` clause joined into one sentence ("You cancelled some items, and the brand couldn't supply others."). The summary has no per-item causes, and separate "it" sentences read as if one person cancelled the whole order for two reasons. The refunds list below names each item. Built by `buildOrderCancellationNotice` (`utils/orderRefundNotice.utils.ts`). An expired unpaid online order gets no block and keeps `OrderTracker`'s "This order was cancelled.".
- `components/RefundDetailsActionBanner.tsx` — "Tell us where to send your Rs. X refund" with an "Add refund details" button that opens `RefundDetailsModal`. Shown while the refund destination says `canEdit` and nothing is saved.
- `components/ShipmentTrackingLine.tsx` — "carrier · tracking number" for a brand-shipped parcel. Used by `ShipmentTrackers` and by the single-shipment order page (the plain `OrderTracker` branch), so a one-brand order also shows its tracking.
- `components/ShipmentTrackers.tsx` — when the order has more than one shipment (`order.shipments`,
  one per brand fulfilment group), renders a per-brand block: the brand name, that shipment's own
  `OrderTracker`, and its carrier + tracking number. A single-shipment order keeps the plain
  order-level `OrderTracker`. `order.fulfilmentSummary` (`UNFULFILLED`/`PARTIALLY_SHIPPED`/
  `SHIPPED`/`FULFILLED`/`CANCELLED`) is the coarse order-level status behind the scenes.
- `components/PendingPaymentPanel.tsx` — shown on the detail page for an unpaid wallet order:
  Resume payment (re-initiate + redirect to the gateway) and Cancel order (with a confirm modal).
- `components/CancelOrderButton.tsx` — the whole-order "Cancel order" control with its confirm
  modal, shown on the detail page for any order the API marks `order.canCancel` (still PLACED or
  PACKED) that is not the unpaid-wallet case `PendingPaymentPanel` already covers. The confirm copy
  switches on `isMoneyUntaken`: a COD order says the buyer hasn't been charged, a paid order
  promises a refund. Both route through `useCancelOrder` → `POST /orders/:id/cancel`.
- `components/CancelItemsModal.tsx` — "Cancel items": a units picker per cancellable line
  (`item.canCancel`, worked out by the API) plus an optional reason. Sends
  `POST /orders/:id/line-cancellations` with an `Idempotency-Key`.
- `components/OrderRefundsSection.tsx` — every refund on the order: amount, why, how the money
  came back (`constants/refundLabels.ts`), and the lines it covered. Shown once
  `order.refundedAmount > 0`. When every entry is `CASH_NOT_COLLECTED` (a cancelled unpaid COD
  order) the heading is "Cancelled items", not "Refunds", because no money moved. The fee line
  reads "Delivery and handling fees" since `feeAmount` can be delivery, COD handling or both.
- `components/RefundDetailsCard.tsx` — the read-only "Refund account" summary, rendered only once a
  destination is saved: Khalti/eSewa ID, or a bank account as its last 4 digits only. While the
  refund is still editable (until staff mark it paid) it has a "Change" button that opens
  `RefundDetailsModal`. With nothing saved it renders nothing; the action banner is the call to action.
- `components/RefundDetailsModal.tsx` — the design-system `Modal` around `RefundDetailsForm`, titled
  "Where should we send your Rs. X refund?" (or "Change your refund account" once nothing is
  awaiting details). Closes when the form reports a successful save.
- `components/RefundDetailsForm.tsx` — Khalti ID, eSewa ID or a bank account (banks from
  `@/features/nepal-banks`), account holder name and a required "This account is mine" box. The wallet ID starts empty (the wallet to refund is not necessarily the delivery phone); the kind and holder name are prefilled (`suggestedKind`/`suggestedAccountName`). Fields are validated in the browser by `refundDestinationFormSchema` and a 422 from the API is mapped onto its field by `extractFieldIssueMessages`.
- `components/StatusBadge.tsx` / `components/TransactionLedger.tsx` — payment/fulfilment badge and
  the transaction history block.
- `api/ordersApi.ts` / `orderSchemas.ts` / `refundSchemas.ts` — `GET /orders`, `GET /orders/:id`,
  `POST /orders/:id/cancel`, `GET /orders/:id/refunds`, `POST /orders/:id/line-cancellations`,
  `GET`/`PUT /orders/:id/refund-destination`, and the response shapes (mirrored from `apps/api`'s
  order module).
- `hooks/useOrder.ts` / `useInfiniteOrders.ts` / `useCancelOrder.ts` — the read queries and the
  cancel mutation.
- `api/trackingSchemas.ts`, `hooks/useOrderTracking.ts` / `useReportNotReceived.ts` /
  `useOrderLiveUpdates.ts`, `constants/trackingStages.ts` / `trackingQueryKeys.ts` — the tracking
  read (`GET /logistics/orders/:id/tracking`), the "didn't arrive" report
  (`POST /logistics/orders/:id/delivery-disputes`) and the live refresh: an
  `ORDER_STATUS_CHANGED` notification for this order over the socket invalidates
  `["orders", id]`, which refetches the order and its tracking.
- `hooks/useOrderRefunds.ts` / `useCancelOrderItems.ts` / `useRefundDestination.ts` /
  `useSaveRefundDestination.ts` — the refund reads and writes. `useCancelOrderItems` keeps one
  idempotency key per attempt and only makes a new one after a success, so a retried click can't
  cancel twice. `useSaveRefundDestination` refreshes everything under `["orders"]`, not only the
  refund details, so the order header ("refund is on its way") and the orders-list row stop asking
  for details as soon as they're saved.
- `constants/refundLabels.ts` / `refundQueryKeys.ts`, `utils/refundDestination.utils.ts` — labels,
  query keys and the destination-kind type guard.

## Funnel

**User-facing**: open `/orders`, tap an order. A paid or COD order shows its delivery progress, and
while it hasn't shipped yet (PLACED or PACKED) a "Cancel order" button lets the buyer call the
whole order off — a COD buyer is told they haven't been charged, a buyer who already paid is
promised a refund. A wallet order whose payment never completed shows "Payment not completed" with
Resume payment / Cancel order instead of a delivery tracker.

**Hub-delivered orders**: the page shows where the order is ("Collecting from the brands", "Out
for delivery" and so on), when it should arrive, each parcel with a link to the delivery
partner's own tracking, and a list of what has happened. It updates by itself when the order
moves. For three days after delivery the buyer can say a parcel didn't arrive; staff see it on the
parcel's timeline.

**Refunds**: on an order still with the brand, "Cancel items" lets the buyer drop some units.
Khalti payments go straight back; a COD order just owes less; anything else (eSewa today) needs a
payout account, so the refund details card appears and the buyer gets an email and a notification
asking for it, then a reminder every 3 days until they add it. Staff pay it by hand and the buyer
is told when it's sent.

**Technical**: `OrderDetailBody` → `useOrder` → `GET /orders/:id`. Resume payment →
`useInitiatePayment` → `redirectToPaymentGateway` (see `../payments/README.md`). Whole-order cancel
comes from either `PendingPaymentPanel` (unpaid wallet order) or `CancelOrderButton`
(`order.canCancel`, any other PLACED/PACKED order) → `useCancelOrder` → `POST /orders/:id/cancel`,
then the `["orders"]` query cache is invalidated so the page and list re-read. The server owns the
"can this still be cancelled" rule (PLACED/PACKED only) and exposes it as `order.canCancel`; the UI
never re-derives it from `fulfilmentStatus`. Refunds: `CancelItemsModal` → `useCancelOrderItems` →
`POST /orders/:id/line-cancellations`; `OrderRefundsSection` → `useOrderRefunds` →
`GET /orders/:id/refunds`; `RefundDetailsActionBanner`/`RefundDetailsCard` → `RefundDetailsModal` → `RefundDetailsForm` → `useSaveRefundDestination` (and `useRefundDestination` for the page)
→ `GET`/`PUT /orders/:id/refund-destination` (only fetched once the order has a refund).

## A cancelled unpaid order has nothing to refund

No money moved on an unpaid COD or wallet order, so `hasNoMoneyTaken` covers both. Failed wallet attempts stay out of the transactions list too, because a shopper reads four failed rows as four failed charges. On a COD order, `utils/cancellationWording.utils.ts` says the shopper won't pay rather than promising a refund, the order shows "Nothing to pay" instead of `DUE`, and the COD line stays out of the transactions list until cash is collected. The API records that line as `SUCCEEDED` at checkout, so its status can't be shown as a payment.

## An unpaid wallet order is not "placed"

A wallet (eSewa/Khalti) order is created with `paymentStatus: INITIATED` and
`fulfilmentStatus: PLACED` (the DB default) — the fulfilment column says PLACED before any money
moves. So `OrderDetailBody` keys the "is this actually a live order" decision off `paymentStatus`,
not the tracker: while `paymentMethod !== COD && paymentStatus === INITIATED` it swaps the success
check-mark and the `OrderTracker` for `PendingPaymentPanel`. Once payment settles (or the API's
60-minute reconciliation sweep expires it) the normal view returns on the next refetch.

**Resume payment self-heals a stale "pending" view.** If the shopper actually completed an earlier
attempt (closed the tab before the callback fired, say), `POST /payments/:id/initiate` re-verifies
it, settles the order, and returns `ALREADY_SETTLED`. `useInitiatePayment` invalidates `["orders"]`
on that error, so `OrderDetailBody` refetches and the panel is replaced by the normal placed-order
view; `PendingPaymentPanel` shows a positive "already went through — refreshing" note and disables
its buttons in the meantime rather than a red error.

## Cancellation and refund status comes from the order's `refundSummary`

`GET /orders/:id` and `GET /orders` both carry `refundSummary` (cancelled units, causes, and the
amounts off cash payment, refunded, coming back and awaiting the shopper's details). We read it
instead of calling the refunds endpoint first because the orders list needs the same facts per
row, and the order page would otherwise wait on a second request before it could say why an order
was cancelled. The detailed `OrderRefundsSection` and the refund-destination query still load
below it, and the destination query is enabled whenever the order has any refund so the "add
refund details" banner and form can appear for every refund, not only after money moved.

Under the total, `buildCancelledMoneyLines` adds "Cancelled" and "You pay" / "You paid" so "Nothing
to pay" no longer sits beside an unexplained total. A fully cancelled order hides "Delivering to".
The "Keep Rs. X ready for the rider" line under the heading uses that same "You pay" amount, not the
order total, so a cash order asks only for what is left after cancellations. When nothing is left
(every item on a parcel still on its way was refunded) the line goes and Payment reads "Nothing to pay".

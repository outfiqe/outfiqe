# brand-orders

## Purpose

Brand shipments (fulfilment groups): list, detail and the actions a brand can take.

## Structure

- `api/`: schemas and client for `/orders/brand/fulfilment-groups`, `/logistics/brand/pickups/:groupId/ready` and unavailable-item reports and `POST .../request-cancellation`.
- `hooks/`: shipments list, one shipment, actions, unavailable reports.
- `utils/shipmentStatus.utils.ts`: payment and order summary wording and next-step rules. Stage labels and tones come from `describeShipmentStatus` in `@outfiqe/components`.
- `components/`: `BrandOrdersPage`, `BrandOrderDetailPage`, `MarkShippedModal`, `ReportUnavailableModal`, `RequestCancellationModal`, `PickupHandoverCard`, `UnavailableReportsList`.

## Funnel

User-facing flow: Brand > Orders, open a shipment (each item shows its photo and, with `products:view`, links to the product), mark it ready for pickup and show the rider the pickup code (or advance a brand-shipped parcel, report an item as unavailable, or ask Outfiqe to cancel the shipment). A member who is also the buyer sees "You can't handle your own order."

Technical flow: component -> hook -> `brandOrdersApi` -> API. Actions require `orders:handle`; payout figures need `earnings:view`.

## Follow-ups

Printable pickup slip (the owner app has one).

# brand-orders

## Purpose

Brand shipments (fulfilment groups): list, detail and the actions a brand can take.

## Structure

- `api/`: schemas and client for `/orders/brand/fulfilment-groups`, `/logistics/brand/pickups/:groupId/ready` and unavailable-item reports and `POST .../request-cancellation`.
- `hooks/`: shipments list, one shipment, actions, unavailable reports.
- `utils/shipmentStatus.utils.ts`: payment and order summary wording and next-step rules. Stage labels and tones come from `describeShipmentStatus` in `@outfiqe/components`.
- `components/`: `BrandOrdersPage`, `BrandOrderDetailPage`, `MarkShippedModal`, `ReportUnavailableModal`, `RequestCancellationModal`, `PickupHandoverCard`, `UnavailableReportsList`, `PickupSlipPrintPage` (`/brand/orders/$groupId/pickup-slip`, `orders:view`; prints the shared `PickupSlipSheet` with only the units still being sent).

## Funnel

User-facing flow: Brand > Orders, open a shipment (each item shows its photo and, with `products:view`, links to the product), mark it ready for pickup, then print the pickup slip and put it on or in the bag, or write the code on the bag, for the rider to scan (or advance a brand-shipped parcel, report an item as unavailable, or ask Outfiqe to cancel the shipment). A member who is also the buyer sees "You can't handle your own order."

Technical flow: component -> hook -> `brandOrdersApi` -> API. Actions require `orders:handle`; payout figures need `earnings:view`.

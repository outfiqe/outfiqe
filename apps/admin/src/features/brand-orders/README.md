# brand-orders

## Purpose

Brand shipments (fulfilment groups): list, detail and the actions a brand can take.

## Structure

- `api/`: schemas and client for `/orders/brand/fulfilment-groups`, `/logistics/brand/pickups/:groupId/ready` and unavailable-item reports and `POST .../request-cancellation`.
- `hooks/`: shipments list, one shipment, actions, unavailable reports.
- `utils/shipmentStatus.utils.ts`: stage labels and next-step rules.
- `components/`: `BrandOrdersPage`, `BrandOrderDetailPage`, `MarkShippedModal`, `ReportUnavailableModal`, `RequestCancellationModal`, `PickupHandoverCard`, `UnavailableReportsList`, `PickupSlipPrintPage` (`/brand/orders/$groupId/pickup-slip`, `orders:view`; prints the shared `PickupSlipSheet` with only the units still being sent).

## Funnel

User-facing flow: Brand > Orders, open a shipment, mark it ready for pickup, then print the pickup slip and put it on or in the bag, or write the code on the bag, for the rider to scan (or advance a brand-shipped parcel, report an item as unavailable, or ask Outfiqe to cancel the shipment). A member who is also the buyer sees "You can't handle your own order."

Technical flow: component -> hook -> `brandOrdersApi` -> API. Actions require `orders:handle`; payout figures need `earnings:view`.

# brand-orders

## Purpose

Brand shipments (fulfilment groups): list, detail and the actions a brand can take.

## Structure

- `api/`: schemas and client for `/orders/brand/fulfilment-groups`, `/logistics/brand/pickups/:groupId/ready` and unavailable-item reports.
- `hooks/`: shipments list, one shipment, actions, unavailable reports.
- `utils/shipmentStatus.utils.ts`: stage labels and next-step rules.
- `components/`: `BrandOrdersPage`, `BrandOrderDetailPage`, `MarkShippedModal`, `ReportUnavailableModal`, `UnavailableReportsList`.

## Funnel

User-facing flow: Brand > Orders, open a shipment, mark it ready for pickup (or advance a brand-shipped parcel, or report an item as unavailable). A member who is also the buyer sees "You can't handle your own order."

Technical flow: component -> hook -> `brandOrdersApi` -> API. Actions require `orders:handle`; payout figures need `earnings:view`.

## Follow-ups

Returns, pickups overview, pickup locations, cancellation request.

# brand-overview

## Purpose

The Brand overview page of a brand workspace: revenue, orders, stock and payout figures for a chosen period.

## Structure

- `api/`: zod schemas and the client for `GET /brands/me/overview?days=`.
- `hooks/useBrandOverview.ts`: react-query hook keyed by period.
- `constants/overviewPeriod.constants.ts`: selectable periods.
- `components/BrandOverviewPage.tsx`: period chips (URL `?range=`), KPI cards, payout cards and charts. It also mounts `features/crm/upgrade`'s `CrmUpgradePromoCard`, which renders only for the owner of a brand workspace whose CRM add-on is not active.
- `components/BrandOverviewDetails.tsx`: best sellers, running low and the money list.
- `components/RecentOrders.tsx`: recent orders, shown with `orders:view`.

The layout follows the main site's brand overview and uses the shared rows from `@outfiqe/components`.

## Funnel

User-facing flow: open Brand > Overview, pick a period, read the numbers, then open a product (with `products:view`), a recent order, or Earnings (with `earnings:view`).

Technical flow: route -> `BrandPermissionGate` (`overview:view`) -> `useBrandOverview` -> `brandOverviewApi` -> `/brands/me/overview`.

## Non-obvious rationale

The endpoint only checks `overview:view` yet returns payout figures, so the UI hides them without `earnings:view`. The API should split this; see follow-ups.

## Follow-ups

- Return payout figures from the API only to members holding `earnings:view`.

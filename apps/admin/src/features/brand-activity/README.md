# brand-activity

## Purpose

Shows the brand's immutable activity log, newest first, including refused attempts.

## Structure

- `api/`: schemas and client for `GET /brands/me/activity` and `/activity/filters`.
- `hooks/useBrandActivity.ts`: cursor-paginated list and filter options.
- `utils/brandActivity.utils.ts`: labels and value formatting.
- `components/`: `BrandActivityPage` (area chips, person picker, date range, Load more) and `ActivityEntryRow` (expandable `{from, to}` changes).

## Funnel

User-facing flow: Brand > Activity, narrow by area, person or dates, expand an entry to see before and after values.

Technical flow: component -> hook -> `brandActivityApi` -> API. Requires `activity_log:view`.

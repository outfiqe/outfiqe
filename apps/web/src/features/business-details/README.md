# Business details (web)

## Purpose

Shows the platform's own business and grievance officer details wherever they are needed.

## Structure

- `api/` — cached server read for public pages and the browser read.
- `hooks/useBusinessDetails.ts` — client query.
- `utils/groupBusinessDetails.ts` — filled values only, split into company and grievance rows.
- `components/BusinessDetailList.tsx` — the rows as a description list.

## Funnel

**User-facing:** the footer, contact page, privacy settings and order receipt show the details that
have been filled in. With none filled in, those places look as they do without them.

**Technical:** page → `getBusinessDetailsServer` or `useBusinessDetails` → `GET /api/business-details`.

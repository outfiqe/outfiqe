# Brand compliance (web)

## Purpose

The brand owner's `/compliance` page: selling status, business verification, supporting documents,
the seller agreement, and commission and settlement terms.

## Structure

- `api/` — `/api/brand-compliance` endpoints.
- `hooks/` — overview query and verification/document mutations.
- `schemas/` — verification form validation and mapping.
- `components/` — one component per page section, plus the dashboard banner.
- `constants/`, `utils/` — labels, upload limits, document download and banner rule.

## Funnel

**User-facing:** the owner reads the selling status card, which lists the steps still open; each step
links down to the section that finishes it. They send business details (grouped into business,
representative and customer-facing fields), upload documents and accept the seller agreement with
their name and role.

**Technical:** page → `BrandComplianceView` → hooks → API client → `/api/brand-compliance/me`; the
seller agreement is accepted through `/api/policies/me/acceptances`.

## Non-obvious rationale

- Selling status is read-only: Outfiqe derives it from the account and the open steps, so the card
  says there is nothing to switch on. While selling requirements are off (`selling.isEnforced`), open
  steps are shown as not required yet instead of as blockers.

- Verified details and documents are locked by the API; the form reflects that and keeps the
  contact, complaint and return term fields editable.
- The banner stays hidden until selling requirements are on, an agreement is pending, or the details
  were sent back.

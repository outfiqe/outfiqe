# Business details

## Purpose

The platform's own business and grievance officer details, entered by a platform admin and shown to
visitors and on order receipts.

## Structure

- `business-details.routes.ts` - the public read and the platform read and save.
- `business-details.controller.ts` / `.service.ts` - the stored value and its audit entry.
- `business-details.schemas.ts` / `.constants.ts` - the accepted fields and their lengths.

## Funnel

**User-facing:**

1. A platform admin fills in the details they have and saves.
2. Visitors see the filled details in the places that show them.

**Technical:**

- Public: `GET /api/business-details` -> controller -> service -> `app_settings`.
- Platform: `GET|PUT /api/platform/business-details` -> compliance guards -> controller (one audit
  entry per save) -> service.

## Non-obvious rationale

- **Every field is optional and starts empty.** Only filled values are returned, and nothing is
  filled in on the business's behalf.
- **A save replaces the whole set**, so a field sent empty or left out is cleared.
- **The value is one `app_settings` row under the `compliance.` prefix**, which the general platform
  settings list skips because that list only handles numbers.

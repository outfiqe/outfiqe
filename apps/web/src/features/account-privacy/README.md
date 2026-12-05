# Account privacy (web)

## Purpose

The `/settings/privacy` page: published documents, acceptance history, data download, account
closure and the ways to raise a complaint.

## Structure

- `components/` — one component per section, composed by `PrivacySettings`.
- `api/accountPrivacyApi.ts` — data export and closure request endpoints.
- `hooks/` — export, closure request and acceptance history queries.
- `utils/downloadJsonFile.ts` — saves the export as a file.

## Funnel

**User-facing:** the person reads documents and history, accepts anything pending, downloads their
data, and can request or cancel account closure.

**Technical:** section → hook → API client → `/api/account/*` and `/api/policies/*`.

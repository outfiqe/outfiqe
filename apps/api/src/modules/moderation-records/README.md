# moderation-records

## Purpose

A permanent, immutable record of every resolved content report: what was reported, why, what the
moderator decided, and when. A record outlives the reported content, the reported user, the
reporter, the report row and the moderator's own account, so the platform can always show that and
how a report was handled.

## Structure

- `moderation-record.routes.ts` — `GET /api/platform/moderation-records` and
  `GET /api/platform/moderation-records/:recordId`, both behind
  `platformGuards.moderationRecordsRead` (`platform:moderation-records:read`). There are no create,
  update or delete endpoints.
- `moderation-record.controller.ts` — request/response glue.
- `moderation-record.service.ts` — reads a page or one record, 404s an unknown record, and writes a
  `moderation-record.viewed` platform audit entry per view.
- `moderation-record.repository.ts` — `create` (takes the caller's transaction client) and the raw
  SQL reads that `LEFT JOIN users` for `decidedByName`.
- `moderation-record.schemas.ts` / `moderation-record.types.ts` / `moderation-record.constants.ts`
  — query validation, view shapes and page-size limits.
- `moderation-record.utils.ts` — `toModerationDecision` and `computePurgeAfter`.

## Funnel

**User-facing:** a moderator resolves a content report in the admin app. Staff with the read
permission can then open the moderation records list, filter it by target, decision and date, and
open any record. A record whose moderator account has since been deleted shows no name (the UI
labels it "former staff member").

**Technical:** `POST /api/content-reports/:id/resolve` → `contentReportService.resolveReport` →
`contentReportRepository.resolveWithModerationRecord` (transaction: guarded report update, then
`moderationRecordRepository.create`). Reads: route → controller → `moderationRecordService` →
`moderationRecordRepository` → `moderation_records` joined to `users`.

## Non-obvious rationale

**No foreign keys.** The table has no relation to users, reports or content, so nothing can cascade
into it. Ids are plain columns; names are resolved at read time.

**Immutability is enforced by the database.** A `BEFORE UPDATE` trigger always raises. A
`BEFORE DELETE` trigger raises unless `purge_after` is set and already past. `TRUNCATE` is not
blocked, which the test database reset relies on.

**Retention unset means kept forever.** `MODERATION_RECORD_RETENTION_DAYS` is optional; when unset
`purge_after` is null and the record can never be deleted. When set, `purge_after` is the decision
time plus that many days. No purge job exists yet.

**Content and people are deliberately not copied.** A snapshot of the reported content and the
author and reporter ids are excluded until legal approves storing them.

**Backfilled rows.** Reports resolved before this module existed were copied in by the migration
with `is_backfilled = true`, `target_existed` null and `decided_by` `MODERATOR` or `UNKNOWN`
depending on whether a resolver was recorded.

**Viewing is audited.** Every list or detail view writes a `moderation-record.viewed` entry; a list
entry holds only the applied filters, never record contents.

## Repeat offenders

After a `REMOVE_CONTENT` resolution on a look or comment, `restrictPostingForRepeatViolations`
runs inside the resolving transaction. It counts the author's removals in the last 90 days from
`moderation_records` (joined to the look or comment to find the author) and, at 3 or more, sets
`users.posting_restricted_until` to now plus 14 days. The count is recomputed from the immutable
records every time, so it is idempotent, and the update only ever extends the restriction, never
shortens it. A restriction blocks publishing (`requireCanPublish`) and keeps new looks out of
discovery. Staff can lift it with `POST /api/platform/users/:userId/clear-posting-restriction`
(`../platform-suspensions`); the count still sees the old violations, so the next upheld one inside
the window restricts again. The author is not notified yet.

## Follow-ups

- Notify an author when a posting restriction starts (no suitable template exists yet).
- A purge job for records past `purge_after`, once a retention period is decided.
- Legal decision on storing a content snapshot and author/reporter ids.

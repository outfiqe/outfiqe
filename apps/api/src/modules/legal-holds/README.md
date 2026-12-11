# legal-holds

## Purpose

Lets authorised staff stop one specific post, outfit build or build photo from being erased when an
account is erased, for example while a copyright complaint or a legal demand is open. A hold names the
content, not the account: everything else of that account is still erased on the normal schedule.

## Structure

- `legal-holds.routes.ts` / `legal-holds.controller.ts`: the endpoints under `/api/platform/legal-holds`,
  guarded by `platform:legal-holds:manage`. Every action, including each view, writes a platform audit
  entry.
- `legal-holds.service.ts`: opening, listing, changing the review date and releasing.
- `legal-holds.repository.ts`: reads and writes holds, answers "which of these targets are held", and
  wakes up deferred erasures when a hold ends.
- `legal-holds.locks.ts`: locks the held rows so a hold and an erasure cannot miss each other.
- `legal-holds.constants.ts`, `.schemas.ts`, `.errors.ts`.

## Funnel

- Staff open a hold with the content type, its id, a reason from a fixed list, a note and a review
  date. The review date is required and must be in the future; Outfiqe sets no default period.
- Only one active hold can exist per piece of content (a partial unique index). Content that is
  already erased cannot be held.
- While a hold is active, the account erasure skips that content, keeps it whole and records a
  deferral with the reason `LEGAL_HOLD`. Other content of the same account is erased.
- Staff can move the review date or release the hold with a note. Releasing wakes the waiting
  `REVISIT_DEFERRED` step of every erasure that deferred the content, so it is erased on the next
  sweep.
- Erasure reads active holds inside its own transaction after locking the content rows, and opening a
  hold locks the same rows first, so one of the two always sees the other.

## Rationale

- The reasons are the ones the compliance plan lists: copyright complaint, fraud investigation, legal
  demand, live dispute. Durations and legal effect are not decided in code.
- An open content report defers erasure the same way but is not a hold; closing the report is what
  releases it.

## Follow-ups

- A hold does not move files into restricted storage, and nothing notifies staff when a review date
  passes.

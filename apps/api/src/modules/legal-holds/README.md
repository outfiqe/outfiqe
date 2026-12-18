# legal-holds

## Purpose

Lets authorised staff stop an account from being erased while a copyright complaint or a legal demand
is open. A hold names one post, outfit build, build photo, or a whole account (`USER`).

## Structure

- `legal-holds.routes.ts` / `legal-holds.controller.ts`: the endpoints under `/api/platform/legal-holds`,
  guarded by `platform:legal-holds:manage`. Every action, including each view, writes a platform audit
  entry.
- `legal-holds.service.ts`: opening, listing, changing the review date and releasing.
- `legal-holds.repository.ts`: reads and writes holds, and checks that a target can still be held.
- `legal-holds.locks.ts`: locks the held rows so a hold and an erasure cannot miss each other.
- `legal-holds.constants.ts`, `.schemas.ts`, `.errors.ts`.

## Funnel

- Staff open a hold with the content type, its id, a reason from a fixed list, a note and a review
  date. The review date is required and must be in the future; Outfiqe sets no default period.
- Only one active hold can exist per piece of content (a partial unique index). Content that is
  already erased cannot be held.
- While a hold is active the owner's whole erasure waits: it is not claimed, or, if already claimed,
  pauses at its next content step (see the account-privacy module). Nothing of the account is erased
  until the hold is released. The owner of a post is its author, of a build every member, of a photo
  its uploader.
- Staff can move the review date or release the hold with a note. The erasure sweep resumes
  the paused erasure once the hold is gone.
- Erasure reads active holds inside its own transaction after locking the content rows, and opening a
  hold locks the same rows first, so one of the two always sees the other.

## Rationale

- The reasons are the ones the compliance plan lists: copyright complaint, fraud investigation, legal
  demand, live dispute. Durations and legal effect are not decided in code.
- An open content report pauses erasure the same way but is not a hold; resolving the report is what
  releases it.
- A `USER` hold can only be placed on an account that is not yet `ERASED`.

## Follow-ups

- A hold does not move files into restricted storage, and nothing notifies staff when a review date
  passes.

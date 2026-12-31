# creators

## Purpose

The admin Muse applications screen: the team reads each application to become a muse, then starts a review, approves, rejects, asks for more information or reopens a recent rejection. Staff can also leave notes that only staff see, see how the applicant measured up on the eligibility requirements when they applied, and invite members to apply.

## Structure

- `components/CreatorsPage.tsx` — the list at `/creators`. Status filter chips (Active, Pending review, Under review, More info required, Approved, Rejected, Withdrawn) and the search text live in the URL (`status`, `q`). Rows show the applicant, how they applied, the status, when it was submitted and a "Reused photo" warning. The shared record list draws loading, empty (per status and per search) and error states with retry.
- `components/MuseApplicationDetailPage.tsx` — the page at `/creators/$applicationId`; it composes the sections below.
  - `MuseApplicationHeader.tsx` — applicant, email, verified, joined date, status, method, submitted date.
  - `OutfiqeProfileCard.tsx` — the main review surface: a button that opens the applicant's Outfiqe profile in the web app.
  - `SocialProfileCard.tsx` — legacy applications only: platform, handle, the full link text and an "Open profile" link (only for https links).
  - `ApplicationPhotos.tsx` — legacy applications only: photo grid with an enlarge dialog and, per photo, the other applications that used it.
  - `ApplicationAnswers.tsx` (the applicant's optional note; applications sent before the long form was retired still show their answers), `ConsentRecord.tsx`, `DecisionPanel.tsx`, `ApplicationHistory.tsx` (timeline and previous applications), `InternalNotes.tsx`.
  - `ReviewActions.tsx` — the action buttons for the application's status; `ReviewReasonModal.tsx` collects the reject reason or the more-info message; `LimitedTextarea.tsx` is the counted textarea both use.
- `components/EligibilitySnapshot.tsx` — the "Eligibility at submission" section: each requirement with the applicant's value, the required value and a Met / Not met badge, plus reviewer signals (looks, held and suppressed looks, reports, duplicate-photo reports, account age, who invited them). Applications submitted before eligibility checks show an explanatory empty state.
- `components/MuseInvitesPage.tsx` — the page at `/creators/invites`: search by name or username, status filter chips with counts (Active, Used, Revoked, Expired), load more, empty/loading/error states and a revoke confirmation. `InviteToApplyModal.tsx` takes a handle and an optional note.
- `api/creatorsApi.ts` — the `/api/muse-applications` calls and the paged list hook. `api/creatorsSchemas.ts` — Zod schemas for the list rows and the detail. `api/museInvitesApi.ts` and `api/museInvitesSchemas.ts` — the `/api/muse-applications/invites` calls, paged list hook and schemas.
- `hooks/useMuseApplicationReview.ts` — the review action mutation and the add-note mutation. `hooks/useMuseInvites.ts` — create and revoke invite mutations and the invite error copy lookup.
- `constants/museApplication.constants.ts` — filters, status descriptions, which actions each status allows, empty-state copy.
- `constants/museInvite.constants.ts` — invite status labels, empty copy and the API error code to message map.
- `utils/eligibilitySnapshot.utils.ts` — turns the snapshot criteria into display rows.
- `utils/museApplication.utils.ts` — which actions are open right now, relative time, labels.

## Funnel

**User-facing:** staff open Muse applications, pick a status or search, and open an application. They open the applicant's Outfiqe profile, read the eligibility snapshot and the optional note (older applications also show their social profile, photos and answers), check the consent record and any earlier applications. With the manage permission they start the review, then approve (after a confirmation), reject with a reason the applicant sees, or ask for more information. A recent rejection can be reopened. Staff with read access see everything but no action buttons and no notes form. The detail page leads with the Outfiqe profile link and the eligibility snapshot. Every new application uses the "Outfiqe profile" method; it has no photos or social link. From the list, "Invitations to apply" opens the invite list; with the manage permission staff invite a member by handle (with an optional note) and can revoke an open invitation.

**Technical:** `routes/_authenticated.creators.index.tsx` → `CreatorsPage` → `useInfiniteMuseApplications` → `creatorsApi.list` → `apiClient` → `GET /api/muse-applications`. `routes/_authenticated.creators.invites.tsx` → `MuseInvitesPage` → `useInfiniteMuseInvites` → `museInvitesApi.list` → `GET /api/muse-applications/invites`; create and revoke go through `useMuseInvites` → `POST` / `DELETE /api/muse-applications/invites[/:id]`. `routes/_authenticated.creators.$applicationId.tsx` → `MuseApplicationDetailPage` → `creatorsApi.get` → `GET /api/muse-applications/:id`. Actions go through `useMuseApplicationReview` → `creatorsApi.<action>` → `POST /api/muse-applications/:id/...`; the API returns the full updated detail, which replaces the cached detail, and the list is invalidated. All of this is served by `apps/api/src/modules/muse-applications`.

## Non-obvious rationale

- The route keeps the `/creators` URL and the `platform:creators:manage` permission so existing links and role grants still work; only the screen changed.
- The reopen button is hidden once `MUSE_REOPEN_WINDOW_DAYS` have passed since the rejection, matching the API; the API stays the source of truth if the clocks differ.
- When another staff member already decided an application, the API answers `APPLICATION_ALREADY_DECIDED` or `INVALID_STATUS_TRANSITION`. The page shows "Someone else already updated this application." and refetches the detail so the buttons match the real status.
- Profile links are only clickable when they are https, and open with `noopener noreferrer nofollow`; the full URL is always shown so a reviewer sees where it goes first.
- The eligibility snapshot is the state frozen when the application was submitted, not the applicant's current numbers. A snapshot that fails validation is treated as missing so a malformed value never blocks a review.
- Invite error codes (unknown handle, not an active shopper, already a muse, application in review, reapply cooldown, invite already open, invite already used) map to fixed copy; anything else falls back to the generic error message.

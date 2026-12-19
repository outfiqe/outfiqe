# creators

## Purpose

The admin Muse applications screen: the team reads each application to become a muse, then starts a review, approves, rejects, asks for more information or reopens a recent rejection. Staff can also leave notes that only staff see.

## Structure

- `components/CreatorsPage.tsx` — the list at `/creators`. Status tabs (Active, Pending review, Under review, More info required, Approved, Rejected, Withdrawn) and the search text live in the URL (`status`, `q`). Rows show the applicant, how they applied, the status, when it was submitted and a "Reused photo" warning. Loading, empty (per tab and per search) and error states with retry.
- `components/MuseApplicationDetailPage.tsx` — the page at `/creators/$applicationId`; it composes the sections below.
  - `MuseApplicationHeader.tsx` — applicant, email, verified, joined date, status, method, submitted date.
  - `SocialProfileCard.tsx` — platform, handle, the full link text and an "Open profile" link (only for https links).
  - `ApplicationPhotos.tsx` — photo grid with an enlarge dialog and, per photo, the other applications that used it.
  - `ApplicationAnswers.tsx`, `ConsentRecord.tsx`, `DecisionPanel.tsx`, `ApplicationHistory.tsx` (timeline and previous applications), `InternalNotes.tsx`.
  - `ReviewActions.tsx` — the action buttons for the application's status; `ReviewReasonModal.tsx` collects the reject reason or the more-info message; `LimitedTextarea.tsx` is the counted textarea both use.
- `api/creatorsApi.ts` — the `/api/muse-applications` calls and the paged list hook. `api/creatorsSchemas.ts` — Zod schemas for the list rows and the detail.
- `hooks/useMuseApplicationReview.ts` — the review action mutation and the add-note mutation.
- `constants/museApplication.constants.ts` — tabs, labels, badge tones, which actions each status allows, empty-state copy.
- `utils/museApplication.utils.ts` — which actions are open right now, relative time, labels.

## Funnel

**User-facing:** staff open Muse applications, pick a tab or search, and open an application. They read the profile or photos, the answers, the consent record and any earlier applications. With the manage permission they start the review, then approve (after a confirmation), reject with a reason the applicant sees, or ask for more information. A recent rejection can be reopened. Staff with read access see everything but no action buttons and no notes form.

**Technical:** `routes/_authenticated.creators.index.tsx` → `CreatorsPage` → `useInfiniteMuseApplications` → `creatorsApi.list` → `apiClient` → `GET /api/muse-applications`. `routes/_authenticated.creators.$applicationId.tsx` → `MuseApplicationDetailPage` → `creatorsApi.get` → `GET /api/muse-applications/:id`. Actions go through `useMuseApplicationReview` → `creatorsApi.<action>` → `POST /api/muse-applications/:id/...`; the API returns the full updated detail, which replaces the cached detail, and the list is invalidated. All of this is served by `apps/api/src/modules/muse-applications`.

## Non-obvious rationale

- The route keeps the `/creators` URL and the `platform:creators:manage` permission so existing links and role grants still work; only the screen changed.
- The reopen button is hidden once `MUSE_REOPEN_WINDOW_DAYS` have passed since the rejection, matching the API; the API stays the source of truth if the clocks differ.
- When another staff member already decided an application, the API answers `APPLICATION_ALREADY_DECIDED` or `INVALID_STATUS_TRANSITION`. The page shows "Someone else already updated this application." and refetches the detail so the buttons match the real status.
- Profile links are only clickable when they are https, and open with `noopener noreferrer nofollow`; the full URL is always shown so a reviewer sees where it goes first.

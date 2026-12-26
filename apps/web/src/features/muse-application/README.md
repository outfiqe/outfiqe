# muse-application

## Purpose

The shopper-facing path to becoming a muse, at `/muse/apply`. A signed-in shopper sees their progress toward the requirements; once they have reached them (or been invited) a single "Apply to become a muse" button opens a short confirm (muse terms checkbox, an optional unticked marketing opt-in, and an optional note) and sends the application. The same page shows where an application stands (in review, more information needed, approved, rejected with a waiting period, withdrawn). It talks to `apps/api/src/modules/muse-applications`.

## Structure

- `components/MuseApplicationPage.tsx` - loads the shopper's state from `GET /muse-applications/me` and picks the view with `resolveMuseApplicationView`.
- `components/MuseApplicationGate.tsx` - the new-application view. Loads `GET /muse-applications/eligibility` and chooses between the closed state (path panel, no button), the already-a-muse card, and the path panel with the invited or eligible banner and the apply button.
- `components/MusePathPanel.tsx`, `MusePathPanelSkeleton.tsx` - "Your path to muse": audience (followers or qualified views, either one), account age, posting weeks and clean record, each with text status and an accessible progress bar.
- `components/ProfilePathToMuseCard.tsx` - the compact "Path to muse" card on the member's own profile (`/profile`, non-muse branch). Shoppers who are not muses only: progress bars while they have not qualified, the same apply button and confirm when eligible or invited, the status with a link to `/muse/apply` while an application is active or the team asked for more, the reapply date after a rejection. Both queries failing degrade to a quiet link to `/muse/apply`; muses, brand owners and team accounts see nothing.
- `components/MuseApplyAction.tsx`, `MuseApplyConfirmModal.tsx` - the apply button and the confirm modal (terms checkbox that gates "Send application", optional note, error banner).
- `components/MuseApplicationNoteForm.tsx` - the "more information requested" view: the team's message and the note, then "Send updated application".
- `components/MuseApplicationStatusCard.tsx`, `WithdrawApplicationModal.tsx`, `MuseApplicationOutcomeCard.tsx`, `MuseApplicationSkeleton.tsx` - the status views. The status card still renders the social profile or photos of an application sent before those methods were retired.
- `hooks/` - `useMyMuseApplication` and `useMuseEligibility` (the queries), `useSubmitMuseApplication`, `useUpdateMuseApplication`, `useWithdrawMuseApplication` (mutations), `useMuseApplicationSync` (what must change after a mutation).
- `api/` - `museApplicationApi` and the zod schemas for the responses and request bodies.
- `utils/` - `museApplicationView` (which view to show), `museApplyAccess` (closed, eligible, invited or both), `museApplicationErrors` (error code to friendly message), `museApplicationDates`.
- `constants/museApplication.constants.ts` - statuses, error codes, paths, query keys. The note limit and terms version come from `@outfiqe/utils` and are never redefined here.

## Funnel

**User-facing:**

1. The shopper taps "Apply to become a muse" (on their own profile card or on `/muse/apply`) (or "See your path to muse" on the Earn page or the post form) and lands on `/muse/apply`.
2. If they have not reached the requirements and are not invited, they see "Your path to muse" and no button. Once eligible (or invited) the button appears under the panel.
3. The button opens a confirm: tick "I accept the Outfiqe muse terms" (the link opens the full terms in a new tab), optionally write a note for the team, press "Send application". That is the whole application.
4. They see "Application sent. We'll email you once it's reviewed." and the status card, which has "Withdraw application".
5. If the team asks for more information, the notification opens the same page: the team's message, the note, and "Send updated application".
6. After a rejection the page shows the reason and the date they can apply again; after that date the button comes back.

**Technical:** `app/(dashboard)/muse/apply/page.tsx` (server, `requireDashboardSession`, noindex) -> `MuseApplicationPage` -> `useMyMuseApplication` -> `museApplicationApi.getMine` -> `GET /api/muse-applications/me`. The confirm modal builds `{ introduction, termsVersion, acceptsTerms }`, the mutation hook sends it, and `useMuseApplicationSync` writes the returned application into the query cache, patches `creatorStatus` in `AuthContext` and calls `router.refresh()`.

## Non-obvious rationale

- **Eligibility is only for the first application.** The gate runs only in the new-application view; in-review, more-info, approved and cooldown views come from `/me`. The server re-checks eligibility on submit, so a `MUSE_NOT_ELIGIBLE` answer invalidates the whole `muse-application` query scope and the page falls back to the closed state.
- **There is one way to apply.** The social-profile and outfit-photo methods were retired: staff review the applicant's Outfiqe profile. An invited member who has not qualified uses the same button; the server accepts them because of the invite.
- **One checkbox, nothing to draft.** The only required input is the terms checkbox and it is never pre-ticked. There is no draft or photo upload any more, so nothing is stored in `localStorage`.
- **Progress values are never hard-coded.** Every threshold shown comes from the eligibility response.

- **Idempotent submit.** The send button is locked while sending and the server's partial unique index allows one active application per user. `ACTIVE_APPLICATION_EXISTS` and similar errors refetch `/me` so the page switches to the status view.
- **Terms outdated stays in the confirm.** `TERMS_OUTDATED` shows its message inside the modal and keeps it open; the applicant reloads to read the latest terms.
- **The page is under the dashboard route group** so signed-out visitors go to login (`requireDashboardSession`) and staff are sent to the admin app; brand owners reach it and see the "not for your account" message.

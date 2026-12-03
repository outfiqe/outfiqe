# muse-application

## Purpose

The shopper-facing application to become a muse, at `/muse/apply`. A signed-in shopper either fills in the application, or sees where their application stands (in review, more information needed, approved, rejected with a waiting period, withdrawn). It talks to `apps/api/src/modules/muse-applications`.

## Structure

- `components/MuseApplicationPage.tsx` - loads the shopper's state from `GET /muse-applications/me` and picks the view with `resolveMuseApplicationView`.
- `components/MuseApplicationForm.tsx` - the form (react-hook-form + zod) in two phases, filling in and review. Runs in create mode (new application) or edit mode (the team asked for more information). Owns the draft, the photo uploads and the submit.
- `components/SocialProfileFields.tsx`, `OutfitPhotosField.tsx`, `AboutYouFields.tsx`, `ConsentFields.tsx` - the sections. `ConsentCheckbox.tsx` is the one checkbox-with-error used by the profile confirmations and the consents. `MuseTermsModal.tsx` summarises the terms.
- `components/MuseApplicationReviewStep.tsx` - the read-only summary with Edit and Submit.
- `components/MuseApplicationStatusCard.tsx`, `WithdrawApplicationModal.tsx`, `MuseApplicationOutcomeCard.tsx`, `MuseApplicationSkeleton.tsx` - the status views.
- `hooks/` - `useMyMuseApplication` (the query), `useSubmitMuseApplication`, `useUpdateMuseApplication`, `useWithdrawMuseApplication` (mutations), `useMuseApplicationSync` (what must change after a mutation), `useMusePhotoUploads` (per-photo upload state), `useMuseDraftAutosave`.
- `api/` - `museApplicationApi` and the zod schemas for the responses and request bodies.
- `schemas/museApplicationForm.schema.ts` - the form schema, one per mode (consents only exist in create mode).
- `utils/` - `museApplicationView` (which view to show), `museApplicationPayload` (form values to request bodies, prefill), `museApplicationErrors` (error code to friendly message), `museDraft` (localStorage draft), `musePhotoFiles` (client-side file checks), `museApplicationDates`.
- `constants/museApplication.constants.ts` - statuses, error codes, photo limits, draft settings, copy lists. Limits, style interests, terms version and `normalizeMuseSocialProfile` come from `@outfiqe/utils` and are never redefined here.

## Funnel

**User-facing:**

1. The shopper taps "Apply to become a muse" anywhere (profile, the drop button, the share target) and lands on `/muse/apply`.
2. They pick "Social profile" or "Outfit photos", answer a few questions, pick 1 to 6 styles, tick four required confirmations (and, if they like, the optional marketing one) and press "Review your application".
3. They check the summary, can go back with "Edit", then press "Submit application". They see "Application sent. We'll email you once it's reviewed." and the status card, which has "Withdraw application".
4. If the team asks for more information, the notification opens the same page: the team's message first, then the form filled in, and "Send updated application".
5. After a rejection the page shows the reason and the date they can apply again; after that date the form comes back.

**Technical:** `app/(dashboard)/muse/apply/page.tsx` (server, `requireDashboardSession`, noindex) -> `MuseApplicationPage` -> `useMyMuseApplication` -> `museApplicationApi.getMine` -> `GET /api/muse-applications/me`. The form builds a body with `museApplicationPayload`, the mutation hook sends it, and `useMuseApplicationSync` writes the returned application into the query cache, patches `creatorStatus` in `AuthContext` and calls `router.refresh()`.

## Non-obvious rationale

- **Drafts live only in the browser.** Answers, method, uploaded photo ids and preview urls are saved to `localStorage` per user id, debounced, and cleared on a successful submit or "Clear draft". There is no server draft: an unsent application is not worth an extra table, and the application row is the only thing staff see. The draft is zod-parsed on load and discarded if it does not parse (corrupt, an older shape, or a style interest that no longer exists). A draft can point at an uploaded photo that was later removed; the server then answers `PHOTO_UNUSABLE` and the applicant removes that photo. Drafts are not used in edit mode, which prefills from the application instead.
- **Consents are separate and never drafted.** Terms, accuracy, content rights and review/processing consent are four separate checkboxes so each is a distinct, provable agreement (the API stores a timestamp for each). The optional marketing opt-in is visually separate and not required. None of them is saved in a draft, so the applicant has to tick them again every time, and nothing is ticked on their behalf.
- **Photos upload one file at a time through the existing pipeline** (`uploadImagesThroughPipeline`), so each photo has its own uploading, failed (with retry) and uploaded state. The shared `ImageUploader` uploads a batch and cannot retry one file, so it is not used. Only uploaded asset ids are submitted. Client checks (JPG, PNG or WebP, 5 MB, no repeat of the same name, size and modified time, at most 5) mirror the upload route's limits; HEIC is not offered here.
- **Edit mode cannot resend existing photos.** The API returns image row ids, not asset ids, so existing photos are shown read-only. "Replace photos" starts a new set of 3 to 5; if the applicant keeps the current photos, `imageAssetIds` is left out of the PATCH.
- **Method cannot change after submit.** The API does not allow it, so edit mode only says which method was used.
- **Idempotent submit.** The button is locked while sending and the server's partial unique index allows one active application per user. `ACTIVE_APPLICATION_EXISTS` and similar errors refetch `/me` so the page switches to the status view.
- **Errors that name a field send the applicant back.** `PHOTO_UNUSABLE`, `DUPLICATE_PHOTO`, `INVALID_SOCIAL_PROFILE`, `SOCIAL_PROFILE_ALREADY_SUBMITTED` and `TERMS_OUTDATED` return from the review step to the form with the message above it.
- **The page is under the dashboard route group** so signed-out visitors go to login (`requireDashboardSession`) and staff are sent to the admin app; brand owners reach it and see the "not for your account" message.

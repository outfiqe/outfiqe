# Policies (web)

## Purpose

Shows published platform documents and collects a person's acceptance of them.

## Structure

- `api/` — `policiesApi` (browser) and `policiesServer` (cached server reads for the legal pages).
- `components/` — `PolicyPage`, `PublishedPolicyDocument`, `PolicyMarkup`, `PolicyVersionHistory`
  for the legal pages; `SignupAgreementField` for sign-up and application forms; `AgreementPrompt`
  for signed-in people with something to accept; `CommunityGuidelinesGate` for the step before a
  shopper's first post; `PolicyLinks`.
- `hooks/` — current versions, agreement status, acceptance, and the sign-up checkbox state.
- `constants/` — the page path of each document type and query keys.
- `utils/` — the merge of pending documents. The light markup parser and the document page paths
  are shared with the admin app from `@outfiqe/utils`.

## Funnel

**User-facing:**

1. A legal page shows the published version, its number, effective date and version history. With
   nothing published it shows the page's built-in text. When the published version can't be
   checked (the API is down or errors) it shows the built-in text under a notice that it may not be
   the latest version, with a "Try again" link that reloads the page.
2. Brand and rider invite and brand application forms show a required checkbox while terms or a
   privacy policy are published, and send the version ids. The shopper register form shows one
   checkbox, "I agree to the Terms of Use and the Community Guidelines, and I have read the Privacy
   Policy", and sends the ids of all three; while no guidelines are published it falls back to the
   terms and privacy wording.
3. A signed-in shopper or brand account with something to accept sees a prompt. It can be closed,
   and opens again when an action answers `AGREEMENT_REQUIRED`.

**Technical:** legal page → `PolicyPage` → `policiesServer` → `/api/policies`. Forms →
`useSignupAgreement` → `/api/policies/current`. Prompt → `useAgreementStatus` and the API client's
agreement handler → `useAcceptPolicies` → `POST /api/policies/me/acceptances`.

## Non-obvious rationale

- `AgreementPrompt` stays closed while `accountSetupRequired` is set: the `/welcome` setup step (`features/account-setup`) collects the same acceptance, and the soft prompt would stack on top of it.

- A version `body` is rendered as headings, bullet lists and paragraphs of plain text. No HTML from
  the body is ever interpreted.
- The current-version read returns `current`, `none` (the API says nothing is published, so the
  built-in text is correct) or `unavailable` (any other failure, reported to Sentry). Only
  `unavailable` shows the notice, and it opts the page out of the static cache with `connection()`
  so that reloading re-asks the API instead of replaying the cached notice.
- The prompt stays closed on `/legal` and `/auth` pages so the documents can be read.
- The prompt also takes the documents from the error itself, because muse terms are asked for by
  the muse actions before the status endpoint lists them.
- Community guidelines are not in the default status read; the composer asks for them with
  `?audience=COMMUNITY`. The status read failing is not fatal: the post goes ahead and the API's
  `AGREEMENT_REQUIRED` answer opens the shared prompt.
- The brand's seller agreement needs a signatory name and role, so it is accepted on `/compliance`.

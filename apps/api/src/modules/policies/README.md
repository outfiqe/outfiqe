# Policies

## Purpose

Versioned platform documents (terms, privacy policy, seller agreement, creator terms and the
informational policies), the record of who accepted which version, and the server-side gate that
asks for acceptance before an account takes on a new obligation.

## Structure

- `policy.constants.ts` — audiences (`USER`, `BRAND`, `CREATOR`, `COMMUNITY`), the document types behind each audience, which audiences each
  account role can belong to, field limits and rate limits.
- `policy.utils.ts` — `resolveDocumentRequirements`, the one pure function that decides what is
  required, plus small helpers.
- `policy.repository.ts` — document versions. `listPublishedSummaries` is the one query that feeds
  the requirement function.
- `acceptance.repository.ts` — acceptance records, paginated lists and accepted/pending counts.
- `acceptance.service.ts` — pending documents, the status of an account, recording acceptance, and
  the check used by registration, invites and brand applications.
- `policy.middleware.ts` — `requireAcceptedPolicies(audiences)`.
- `policy.service.ts` / `policy.controller.ts` / `policy.routes.ts` — public reads and the
  signed-in account's endpoints under `/api/policies`.
- `policy.admin.service.ts` / `policy.admin.controller.ts` / `policy.admin.routes.ts` — platform
  management under `/api/platform/policies`.
- `policy.schemas.ts`, `policy.types.ts`, `policy.errors.ts`.
- `policy.utils.test.ts`, `policy.integration.test.ts`, `policy.signup.integration.test.ts`.

A version `body` is plain text with light markup: `## ` headings, `- ` bullets and blank lines
between paragraphs.

## Funnel

**User-facing:**

1. A platform admin with the compliance permissions writes a draft, then publishes it, either now
   or from a future date.
2. Anyone can read the current version, the history and any published version.
3. A new account (registration or invite) and a brand application send the ids of the versions the
   person ticked. A shopper registering by email also ticks the community guidelines in the same
   checkbox when a version is published, so the first-post gate never asks them again.
4. A signed-in person with pending documents can still read and manage what already exists, but
   placing an order, sending or paying an outfit offer, applying as a muse, posting a look and
   changing a product answer `403 AGREEMENT_REQUIRED` with the pending documents until accepted.
   4a. A customer who signed up with Google has accepted nothing yet. `accountSetupRequired` locks every other route until they finish `POST /auth/account-setup`, which records the Terms, Privacy Policy and Community Guidelines with source `SOCIAL_SIGN_IN` (see the auth README). The `/policies/me/*` routes stay open for it.
5. A brand owner accepts the seller agreement once for the brand, giving their name and role.

**Technical:**

- Public: `GET /current`, `GET /:documentType`, `GET /:documentType/versions`,
  `GET /:documentType/versions/:versionNumber` → `policy.service` → `policy.repository`.
- Account: `GET /me/status`, `GET /me/acceptances`, `POST /me/acceptances` →
  `acceptance.service` → `policy.repository` + `acceptance.repository`.
- Gate: route → `requireAcceptedPolicies` → `acceptance.service.listPendingDocuments`. Inside a brand workspace, a route that needs the brand agreements also checks the brand owner's acceptance (`listPendingBrandDocumentsForBrand`): staff accept only their own user terms, so without this they could sell for a brand whose owner never signed the Seller Agreement. Refused with 403 `BRAND_AGREEMENT_PENDING`.
- Platform: guards `platformGuards.complianceRead` / `complianceManage` →
  `policy.admin.controller` (writes one platform audit entry per change) →
  `policy.admin.service` → repositories.

## Non-obvious rationale

- **Shopper email sign-up also requires the guidelines.** `assertUserAgreementsAccepted` takes the audiences to check; registration passes `SHOPPER_SIGNUP_AUDIENCES` (user terms and community), so when a guidelines version is in force it must be among the accepted ids, and with none published signup is not blocked. Invite and brand-application sign-ups keep checking the user terms only: they create staff, brand and rider accounts that are not part of the community audience (the brand-workspace staff invite creates a shopper-role account, which accepts the guidelines at its first post). Social sign-in auto-creates accounts without recording any acceptance at creation (the `SOCIAL_SIGN_IN` source is only used by the later prompt), so those accounts accept through the prompt and the first-post gate.
- **The community audience is asked only when posting.** `COMMUNITY` maps to the community guidelines and applies to shopper accounts. It is left out of `GET /me/status` unless the caller passes `?audience=COMMUNITY`, so publishing guidelines never prompts every shopper at sign-in. `requireCanPublish` (`#lib/publish-guard.utils.js`) checks it when someone posts a look, and acceptance goes through the usual `POST /me/acceptances`.

- **What counts as accepted.** For each document type, find the newest published version that is
  already effective and asks for re-acceptance; if none does, take the first published version.
  Accepting that version or any later published one satisfies the requirement, so a version with a
  future effective date can be accepted early.
- **Nothing is required before a version takes effect.** A document type whose only published
  versions are in the future is not yet enforced anywhere.
- **Nothing published means nothing changes.** Registration, brand applications and every gated
  route behave as they do without this module until an admin publishes a version.
- **The gate fails closed.** A database error while checking is returned as an error; the request
  does not continue.
- **Audiences follow the account role.** Terms and privacy apply to shoppers and brand accounts,
  the seller agreement to brand accounts (checked against the brand, so brand staff are covered
  once the owner accepts), creator terms to shopper accounts. Platform admin, tenant staff and
  rider accounts have no pending documents. The status endpoint lists creator terms only for
  approved muses: a member with a muse application under review has accepted the muse terms in
  the application form and is not asked for the creator terms until they are approved.
- **Invite sign-up still asks for terms and privacy for every role**, including staff and rider
  invites, because the account is being created at that moment.
- **Social sign-in creates the account without acceptance.** The status endpoint and the gate
  cover it afterwards.
- **Published versions and acceptances are immutable in the database**, through triggers, not only
  in code. Partial unique indexes allow one draft per document type and one acceptance per
  version for a person or a brand, which is what makes accepting twice harmless. `TRUNCATE` does
  not fire row triggers, so integration test resets still work.
- **`createdById` and `publishedById` are plain columns**, without foreign keys, so nothing that
  happens to an account ever needs to update a published row.
- **An admin impersonating an account cannot accept for it.**
- **Body length is capped** so a draft stays within the API's JSON body limit.
- **Brand selling hold.** A brand accepting an agreement, and publishing a seller agreement version,
  refresh the hold described in `../brand-compliance/README.md`.

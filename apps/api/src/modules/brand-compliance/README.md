# Brand compliance

## Purpose

A brand's business verification, the overview of what applies to it as a seller, the platform's
review of that verification, and the selling requirements that can be switched on for every brand.

## Structure

- `brand-compliance.routes.ts` / `.controller.ts` / `.service.ts` — the brand owner's endpoints
  under `/api/brand-compliance`.
- `brand-compliance.admin.routes.ts` / `.admin.controller.ts` / `.admin.service.ts` — platform
  review and the selling requirements switch under `/api/platform/brand-compliance`.
- `brand-compliance.repository.ts` — verification records, the review list and brand counts.
- `verification-document.service.ts` / `.repository.ts` / `.http.ts` — document upload, listing,
  removal and download.
- `brand-standing.service.ts` — outstanding requirements and whether a brand can sell.
- `brand-compliance.guards.ts` — resolves the caller's own brand and requires the owner.
- `verification-review.notifications.ts` — the email sent to the owner after a decision.
- `selling-hold.service.ts` / `.constants.ts` — the enforcement setting and the stored hold on a
  brand.
- `brand-compliance.schemas.ts`, `.types.ts`, `.constants.ts`, `.errors.ts`, `.utils.ts`.

## Funnel

**User-facing:**

1. The brand owner opens the overview: verification, documents, seller agreement, commission rules
   and exemptions, how long earnings are held after delivery, account status and whether selling is
   currently possible.
2. The owner saves the business details, then adds documents.
3. A platform admin reviews them and approves with a note on how the documents were checked, or
   rejects with a reason. The owner is emailed. A
   verified record can be reopened.
4. A platform admin sees how many active brands do not yet meet the requirements, then turns the
   selling requirements on or off.

**Technical:**

- Brand: `GET /me`, `PUT /me/verification`, `GET|POST /me/documents`,
  `GET|DELETE /me/documents/:documentId` → controller → service → repository.
- Platform: `GET /brand-compliance/verifications`, `GET /brand-compliance/brands/:brandId`,
  `GET .../documents/:documentId`, `POST .../approve|reject|reopen`,
  `GET|PUT /brand-compliance/enforcement` → compliance guards → admin controller (one platform
  audit entry per change and per document download) → admin service.
- Hold: verification changes, a brand accepting an agreement, a new brand from an approved
  application, publishing a seller agreement and the five-minute job all call the selling hold
  service, which sets or clears `Brand.sellingHeldAt`.

## The selling gate

While `compliance.brandSellingRequirementsEnforced` is off, which is the default, no brand is held.
While it is on, a brand is held unless its verification is `VERIFIED` and, once a seller agreement
is in effect, the brand has accepted a version that satisfies it.

A held or suspended brand's products are left out of the storefront and cannot be bought, whether
through buy now or the cart. The shared rules are `SELLABLE_BRAND_WHERE` and `isBrandSellable`.
Cached rails such as trending and sale can still show a held product until their cache expires;
checkout refuses it in the meantime.

## Non-obvious rationale

- **The hold is stored on the brand**, so every storefront query filters on one column. Requests
  refresh it right away; if that refresh fails the change itself still succeeds, the failure is
  logged and the job applies it within five minutes. The job is also what picks up a version
  reaching its effective date.
- **The switch can only be turned on once a seller agreement is published.** Its value is kept in
  `app_settings` under the `compliance.` prefix, which the general platform settings list skips.
- **Verification documents are stored in the database**, never in `/uploads`, which is served
  publicly. File content is selected only by the two authorised downloads. The file type is decided
  by the file's first bytes, and the stored name takes the matching extension.
- **Documents belong to a verification record**, so the business details are saved first.
- **A verified record is mostly locked.** Only the representative's phone and email, the complaint
  contact and the return terms can change, and documents cannot be added or removed. Reopening
  returns it to `SUBMITTED`, which also puts the brand back on hold while the requirements are on.
- **An approval carries a note.** `POST .../approve` takes `{ submittedAt, note }`. The note is
  stored on the verification (`approvalNote`), written to the audit record and returned, with the
  reviewer's name, only by the platform detail (`findReviewedVerification`). The brand's own
  overview reads `findVerification`, which does not select it. Reject, reopen and resubmission clear
  it, so a note always describes the current approval. Records approved without one show none.
- **A review names the submission it looked at.** Approve and reject send `submittedAt`, which
  changes when details or documents change, so a decision cannot land on something the reviewer
  has not seen.
- **Only the brand owner has access**, and a suspended brand can read but not change anything.
- **Removed documents are kept** with a removal date and are no longer listed or downloadable.
- **The brand overview omits the reason of a commission exemption**, which is an admin's note.
- **The agreement history is the latest twenty acceptances** for the brand.

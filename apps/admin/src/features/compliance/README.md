# Compliance (admin)

## Purpose

The platform team's workspace for brand verification, platform documents and the records and
requests around them. It needs `platform:compliance:read`; changing anything needs
`platform:compliance:manage`.

## Structure

- `components/` - page header, load error with retry, "Load more" and the reason dialog.
- `constants/` - the query key root, page size and empty value text.
- `verifications/` - the brand verification queue and one brand's review (details, documents,
  selling standing, approve, reject and reopen).
- `agreements/` - versions of each document, the draft editor with preview, publishing and the
  read-only view of a version.
- `acceptances/` - accepted and pending counts for the versions in force, and the filterable list of
  acceptance records.
- `business-details/` - the platform's own business and grievance officer details.
- `selling-requirements/` - the switch that holds brands back from selling, with its counts.
- `account-closures/` - requests to close an account, completed with a note or cancelled, plus a one-click final payout of any balance still owed.

## Funnel

**User-facing:**

1. Compliance opens on the submissions awaiting review. The filter also shows verified, rejected,
   not submitted and all brands.
2. Opening a brand shows its business details, documents and whether it can sell.
3. A manager approves with a note on how the documents were checked, rejects with a reason, or
   reopens a verified record. A verified brand shows who approved it, when, and the note.
4. Under Agreements a manager picks a document, writes a draft (a new one starts from the latest
   published text), checks the preview, saves, and publishes now or from a later date.

5. Acceptance records shows the counts for each required document and lists who accepted what,
   filtered by document, version, email or brand. The version filter offers the latest page of
   published versions.

6. Business details holds optional fields. Saving replaces the whole set, so an emptied field is
   cleared. Nothing is filled in on the business's behalf.
7. Selling requirements shows how many active brands do not meet the requirements. Turning the
   switch on or off asks for confirmation with that count. It cannot be turned on until a seller
   agreement is published.
8. Account closures lists requests by status, including accounts that closed themselves and those
   reopened since. Completing needs a note; cancelling does not. Completing an active account emails
   its holder a reopen link. When the person still has an open shop or is on the platform team, the
   server's message is shown with a link to where that is sorted out. A waiting request shows the balance owed, and so does a completed one whose account is still closed: money that arrived after the closure can be paid out the same way, and erasure waits until it is settled. Staff with the manage permission can pay out a balance after confirming: it becomes one withdrawal in the finance queue, and the row shows "Final payout in the finance queue" until it is paid. Completing while money is still owed lists what is unsettled.

**Technical:** route → page → feature `api/` → `/api/platform/brand-compliance` or
`/api/platform/policies`.

## Non-obvious rationale

- **Documents are downloaded through the signed-in API client** and saved from memory, because they
  have no public address.
- **A review sends the `submittedAt` it was looking at.** If the brand changed something in between,
  the server refuses, the message is shown and the record reloads.
- **Publishing is permanent.** The dialog says so and shows the effective date. A draft with
  unsaved changes cannot be published, so what is published is what was saved.
- **The preview reads the text the same way the web app does** (`parsePolicyMarkup` in
  `@outfiqe/utils`).
- **Manage actions are hidden, not disabled,** without the manage permission. The server enforces it
  either way.

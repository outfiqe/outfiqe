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

## Funnel

**User-facing:**

1. Compliance opens on the submissions awaiting review. The filter also shows verified, rejected,
   not submitted and all brands.
2. Opening a brand shows its business details, documents and whether it can sell.
3. A manager approves, rejects with a reason, or reopens a verified record.

**Technical:** route → page → `verifications/api` → `/api/platform/brand-compliance`.

## Non-obvious rationale

- **Documents are downloaded through the signed-in API client** and saved from memory, because they
  have no public address.
- **A review sends the `submittedAt` it was looking at.** If the brand changed something in between,
  the server refuses, the message is shown and the record reloads.
- **Manage actions are hidden, not disabled,** without the manage permission. The server enforces it
  either way.

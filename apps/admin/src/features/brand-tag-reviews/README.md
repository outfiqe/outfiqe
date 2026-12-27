# brand-tag-reviews

## Purpose

Lets brand team members approve or decline the product tags members and muses add to their looks, and remove a tag that is already live.

## Structure

- `api/`: schemas and client for `/tag-reviews` (list, pending count, approve, reject).
- `hooks/`: cursor-paginated queue per status and author kind (`taggedAs`), the pending count, and the approve and reject mutations.
- `components/BrandTagReviewsPage.tsx`: the page. The filters (`BrandTagReviewFilters`), the card (`BrandTagReviewCard`), the decline dialog (`BrandRejectTagModal`) and their wording come from `@outfiqe/components`, shared with the main site.

## Funnel

User-facing flow: Brand > Tag reviews. The Waiting tab lists tags members and muses added to the brand's products, narrowed by "Tagged by" if wanted. Creator and look links open the main site. A member approves one, approves and trusts the person (their later tags skip the queue), or declines it with a reason and an optional note. The Approved tab lets a member remove a live tag.

Technical flow: component -> hook -> `brandTagReviewsApi` -> API. Every call requires `tag_reviews:manage`. A member who is also the person that tagged the product gets `BRAND_SELF_DEALING`, shown as "You can't handle your own order."

## Non-obvious rationale

- Setting the brand's tag policy (open, trusted only, review every tag) is not here. It stays with the brand owner.

## Follow-ups

None.
